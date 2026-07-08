import { Worker } from 'bullmq'
import type { FastifyInstance } from 'fastify'

export function bookingExpiryWorker(
  app: FastifyInstance,
  connection: { url: string }
): Worker {
  return new Worker(
    'booking-expiry',
    async (job) => {
      const { bookingId, chargerId } = job.data as { bookingId: string; chargerId: string }

      // Check if booking is still confirmed (no-show if not started)
      const [booking] = await app.sql`
        SELECT b.id, b.status, b.user_id,
          (SELECT COUNT(*) FROM sessions s
           WHERE s.booking_id = b.id AND s.status IN ('initiated','charging')
          )::integer AS has_active_session
        FROM bookings b
        WHERE b.id = ${bookingId}
      `

      if (!booking || booking.status !== 'confirmed') return
      if (booking.hasActiveSession > 0) return // user started charging

      // Mark as no-show
      await app.sql`
        UPDATE bookings SET status = 'no_show', updated_at = NOW()
        WHERE id = ${bookingId}
      `

      // Promote all remaining queue members up by 1
      const queuedBookings = await app.sql<{ id: string; userId: string; queue_position: number }[]>`
        SELECT id, user_id, queue_position FROM bookings
        WHERE charger_id = ${chargerId}
          AND status = 'confirmed'
          AND queue_position > 1
          AND slot_start > NOW()
        ORDER BY queue_position ASC
      `

      for (const qb of queuedBookings) {
        await app.sql`
          UPDATE bookings SET queue_position = queue_position - 1 WHERE id = ${qb.id}
        `
      }

      // Notify whoever is now first in queue
      const newFirst = queuedBookings[0]
      if (newFirst) {
        await app.queues.notifications.add('queue-promoted', {
          userId: newFirst.userId,
          bookingId: newFirst.id,
        })
      }

      app.log.info({ bookingId }, 'Booking marked as no-show')
    },
    { connection, concurrency: 5 }
  )
}
