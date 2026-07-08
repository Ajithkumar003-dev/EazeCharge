import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { BOOKING } from '@eazecharge/shared'
import dayjs from 'dayjs'

const createBookingSchema = z.object({
  chargerId: z.string().uuid(),
  connectorId: z.string().min(1),
  slotStart: z.string().datetime(),
  vehicleId: z.string().uuid().optional(),
  addToCalendar: z.boolean().default(false),
})

export async function bookingRoutes(app: FastifyInstance) {
  // ── POST /bookings — Create booking ─────────────────────────────────────
  app.post<{ Body: z.infer<typeof createBookingSchema> }>(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['Bookings'] } },
    async (request, reply) => {
      const userId = request.user.sub
      const body = createBookingSchema.parse(request.body)

      const slotStart = dayjs(body.slotStart)
      const now = dayjs()
      const maxBookingTime = now.add(BOOKING.MAX_ADVANCE_HOURS, 'hour')

      // Validate slot timing
      if (slotStart.isBefore(now)) {
        return reply.status(400).send({ code: 'SLOT_PAST', message: 'Slot start must be in the future' })
      }
      if (slotStart.isAfter(maxBookingTime)) {
        return reply.status(400).send({
          code: 'SLOT_TOO_FAR',
          message: `Bookings only allowed up to ${BOOKING.MAX_ADVANCE_HOURS} hours in advance`,
        })
      }

      const slotEnd = slotStart.add(BOOKING.SLOT_DURATION_MINUTES, 'minute')

      // Check for conflicting bookings on same connector
      const [conflict] = await app.sql`
        SELECT id FROM bookings
        WHERE charger_id = ${body.chargerId}
          AND connector_id = ${body.connectorId}
          AND status = 'confirmed'
          AND tstzrange(slot_start, slot_end) && tstzrange(${slotStart.toISOString()}, ${slotEnd.toISOString()})
      `

      if (conflict) {
        // Check queue position
        const [queueCount] = await app.sql`
          SELECT COUNT(*)::integer AS count FROM bookings
          WHERE charger_id = ${body.chargerId}
            AND status = 'confirmed'
            AND slot_start BETWEEN ${slotStart.toISOString()} AND ${slotEnd.toISOString()}
        `

        const queuePosition = (queueCount?.count ?? 0) + 1

        // Add to virtual queue instead
        const [booking] = await app.sql`
          INSERT INTO bookings (
            user_id, charger_id, vehicle_id, connector_id,
            slot_start, slot_end, queue_position, status
          ) VALUES (
            ${userId}, ${body.chargerId}, ${body.vehicleId ?? null}, ${body.connectorId},
            ${slotStart.toISOString()}, ${slotEnd.toISOString()}, ${queuePosition}, 'confirmed'
          )
          RETURNING id, slot_start, slot_end, queue_position, confirmation_code
        `

        // Schedule queue reminder notification
        const notifyAt = slotStart.subtract(BOOKING.QUEUE_NOTIFICATION_MINUTES, 'minute')
        await app.queues.notifications.add(
          'queue-reminder',
          { bookingId: booking!.id, userId },
          { delay: Math.max(0, notifyAt.diff(now, 'ms')) }
        )

        return reply.status(201).send({
          bookingId: booking!.id,
          slotStart: booking!.slotStart,
          slotEnd: booking!.slotEnd,
          queuePosition,
          confirmationCode: booking!.confirmationCode,
          message: `Slot busy — you're #${queuePosition} in queue. We'll notify you 10 min before your turn.`,
        })
      }

      // Direct booking
      const [booking] = await app.sql`
        INSERT INTO bookings (
          user_id, charger_id, vehicle_id, connector_id,
          slot_start, slot_end, status
        ) VALUES (
          ${userId}, ${body.chargerId}, ${body.vehicleId ?? null}, ${body.connectorId},
          ${slotStart.toISOString()}, ${slotEnd.toISOString()}, 'confirmed'
        )
        RETURNING id, slot_start, slot_end, confirmation_code
      `

      // Schedule expiry job (no-show grace period)
      await app.queues.bookingExpiry.add(
        'expire-no-show',
        { bookingId: booking!.id, chargerId: body.chargerId },
        { delay: slotStart.diff(now, 'ms') + BOOKING.GRACE_PERIOD_MINUTES * 60 * 1000 }
      )

      // Schedule slot reminder (10 min before)
      const remindAt = slotStart.subtract(10, 'minute')
      if (remindAt.isAfter(now)) {
        await app.queues.notifications.add(
          'slot-reminder',
          { bookingId: booking!.id, userId, chargerId: body.chargerId },
          { delay: remindAt.diff(now, 'ms') }
        )
      }

      // Send booking confirmation notification
      await app.queues.notifications.add('booking-confirmed', {
        userId,
        bookingId: booking!.id,
        slotStart: booking!.slotStart,
        confirmationCode: booking!.confirmationCode,
      })

      return reply.status(201).send({
        bookingId: booking!.id,
        slotStart: booking!.slotStart,
        slotEnd: booking!.slotEnd,
        queuePosition: null,
        confirmationCode: booking!.confirmationCode,
      })
    }
  )

  // ── GET /bookings — User's bookings ──────────────────────────────────────
  app.get<{ Querystring: { status?: string } }>(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['Bookings'] } },
    async (request) => {
      const userId = request.user.sub
      const { status } = request.query

      const bookings = await app.sql`
        SELECT
          b.id, b.slot_start, b.slot_end, b.status, b.queue_position,
          b.confirmation_code, b.created_at,
          c.name AS charger_name, c.address AS charger_address,
          c.city, ST_X(c.location::geometry) AS lng, ST_Y(c.location::geometry) AS lat,
          v.nickname AS vehicle_nickname, v.make, v.model
        FROM bookings b
        JOIN chargers c ON c.id = b.charger_id
        LEFT JOIN vehicles v ON v.id = b.vehicle_id
        WHERE b.user_id = ${userId}
          ${status ? app.sql`AND b.status = ${status}` : app.sql``}
        ORDER BY b.slot_start DESC
        LIMIT 50
      `

      return bookings
    }
  )

  // ── POST /bookings/:id/cancel ─────────────────────────────────────────────
  app.post<{
    Params: { bookingId: string }
    Body: { reason?: string }
  }>(
    '/:bookingId/cancel',
    { preHandler: [app.authenticate], schema: { tags: ['Bookings'] } },
    async (request, reply) => {
      const { bookingId } = request.params
      const userId = request.user.sub

      const [booking] = await app.sql<{ id: string; status: string; slotStart: string; chargerId: string; cancelationReason?: string }[]>`
        SELECT id, status, slot_start, charger_id FROM bookings
        WHERE id = ${bookingId} AND user_id = ${userId}
      `

      if (!booking) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Booking not found' })
      }
      if (booking.status !== 'confirmed') {
        return reply.status(409).send({ code: 'CANNOT_CANCEL', message: 'Only confirmed bookings can be cancelled' })
      }
      if (dayjs(booking.slotStart).isBefore(dayjs())) {
        return reply.status(409).send({ code: 'SLOT_STARTED', message: 'Cannot cancel a slot that has already started' })
      }

      await app.sql`
        UPDATE bookings SET
          status = 'cancelled',
          cancelled_at = NOW(),
          cancellation_reason = ${request.body?.reason ?? null}
        WHERE id = ${bookingId}
      `

      // Promote remaining queue members up by 1
      const queuedBookings = await app.sql<{ id: string; userId: string }[]>`
        SELECT id, user_id FROM bookings
        WHERE charger_id = ${booking.chargerId}
          AND status = 'confirmed'
          AND queue_position > 1
          AND slot_start = ${booking.slotStart}
        ORDER BY queue_position ASC
      `

      for (const qb of queuedBookings) {
        await app.sql`
          UPDATE bookings SET queue_position = queue_position - 1 WHERE id = ${qb.id}
        `
      }

      const newFirst = queuedBookings[0]
      if (newFirst) {
        await app.queues.notifications.add('queue-promoted', {
          userId: newFirst.userId,
          bookingId: newFirst.id,
        })
      }

      return { message: 'Booking cancelled' }
    }
  )
}
