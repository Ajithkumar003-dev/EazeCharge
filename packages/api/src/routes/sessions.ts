import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { SESSION } from '@eazecharge/shared'

const startSessionSchema = z.object({
  chargerId: z.string().uuid(),
  connectorId: z.string().min(1),
  bookingId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
  paymentMethod: z.enum(['upi', 'card', 'netbanking', 'wallet', 'rfid', 'crypto', 'corporate']),
  socStart: z.number().int().min(0).max(100).optional(),
})

export async function sessionRoutes(app: FastifyInstance) {
  // ── POST /sessions — Start charging session ──────────────────────────────
  app.post<{ Body: z.infer<typeof startSessionSchema> }>(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['Sessions'] } },
    async (request, reply) => {
      const userId = request.user.sub
      const body = startSessionSchema.parse(request.body)

      // Verify charger + connector exists and is available
      const [charger] = await app.sql`
        SELECT id, name, status, connectors FROM chargers
        WHERE id = ${body.chargerId} AND deleted_at IS NULL
      `
      if (!charger) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Charger not found' })
      }

      const connectors = charger.connectors as Array<{ id: string; status: string; pricePerKwh: number }>
      const connector = connectors.find((c) => c.id === body.connectorId)
      if (!connector) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Connector not found' })
      }
      if (connector.status === 'occupied') {
        return reply.status(409).send({ code: 'CONNECTOR_OCCUPIED', message: 'Connector is currently occupied' })
      }

      // Check for existing active session (prevent duplicate)
      const [existingSession] = await app.sql`
        SELECT id FROM sessions
        WHERE user_id = ${userId} AND status IN ('initiated', 'charging')
      `
      if (existingSession) {
        return reply.status(409).send({
          code: 'SESSION_ACTIVE',
          message: 'You already have an active charging session',
          sessionId: existingSession.id,
        })
      }

      // Create session
      const [session] = await app.sql`
        INSERT INTO sessions (
          user_id, charger_id, vehicle_id, connector_id, booking_id,
          price_per_kwh, payment_method, status, soc_start
        ) VALUES (
          ${userId}, ${body.chargerId}, ${body.vehicleId ?? null},
          ${body.connectorId}, ${body.bookingId ?? null},
          ${connector.pricePerKwh}, ${body.paymentMethod}, 'initiated',
          ${body.socStart ?? null}
        )
        RETURNING id
      `

      // Create Razorpay order if needed (pre-auth)
      let paymentOrder = null
      if (['upi', 'card', 'netbanking'].includes(body.paymentMethod)) {
        // Create with a hold amount, actual charge after session ends
        paymentOrder = {
          id: `order_${Date.now()}`,
          note: 'Payment will be captured after charging session ends',
        }
      }

      // Update connector status in Redis cache (immediate)
      await app.redis.hSet(
        `charger:${body.chargerId}:connectors`,
        body.connectorId,
        'occupied'
      )

      // Publish status update
      await app.redis.publish(
        `charger:${body.chargerId}:status`,
        JSON.stringify({
          chargerId: body.chargerId,
          connectorId: body.connectorId,
          status: 'occupied',
        })
      )

      return reply.status(201).send({
        sessionId: session!.id,
        paymentOrder,
        message: 'Session initiated. Connect to charger to begin.',
      })
    }
  )

  // ── GET /sessions/:id — Live session status ──────────────────────────────
  app.get<{ Params: { sessionId: string } }>(
    '/:sessionId',
    { preHandler: [app.authenticate], schema: { tags: ['Sessions'] } },
    async (request, reply) => {
      const { sessionId } = request.params
      const userId = request.user.sub

      const [session] = await app.sql`
        SELECT
          s.*,
          c.name AS charger_name,
          c.address AS charger_address,
          v.nickname AS vehicle_nickname
        FROM sessions s
        JOIN chargers c ON c.id = s.charger_id
        LEFT JOIN vehicles v ON v.id = s.vehicle_id
        WHERE s.id = ${sessionId} AND s.user_id = ${userId}
      `

      if (!session) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Session not found' })
      }

      // Fetch live metrics from Redis if active
      let liveMetrics = null
      if (session.status === 'charging') {
        const cached = await app.redis.get(`session:${sessionId}:metrics`)
        if (cached) liveMetrics = JSON.parse(cached)
      }

      return { ...session, liveMetrics }
    }
  )

  // ── POST /sessions/:id/stop — Stop charging session ─────────────────────
  app.post<{ Params: { sessionId: string } }>(
    '/:sessionId/stop',
    { preHandler: [app.authenticate], schema: { tags: ['Sessions'] } },
    async (request, reply) => {
      const { sessionId } = request.params
      const userId = request.user.sub

      const [session] = await app.sql`
        SELECT s.*, c.name AS charger_name
        FROM sessions s
        JOIN chargers c ON c.id = s.charger_id
        WHERE s.id = ${sessionId} AND s.user_id = ${userId}
          AND s.status IN ('initiated', 'charging', 'paused')
      `

      if (!session) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Active session not found' })
      }

      const endedAt = new Date().toISOString()
      const co2Saved = Number(session.energyKwh) * SESSION.CO2_KG_PER_KWH

      await app.sql`
        UPDATE sessions SET
          status = 'completed',
          ended_at = ${endedAt},
          co2_saved_kg = ${co2Saved}
        WHERE id = ${sessionId}
      `

      // Deduct from wallet if wallet payment
      if (session.paymentMethod === 'wallet' && session.energyCostInr > 0) {
        const [walletUpdate] = await app.sql<{ id: string }[]>`
          UPDATE users SET wallet_balance = wallet_balance - ${session.energyCostInr}
          WHERE id = ${userId} AND wallet_balance >= ${session.energyCostInr}
          RETURNING id
        `
        if (walletUpdate) {
          await app.sql`
            UPDATE sessions SET payment_status = 'captured' WHERE id = ${sessionId}
          `
        } else {
          await app.sql`
            UPDATE sessions SET payment_status = 'failed' WHERE id = ${sessionId}
          `
        }
      }

      // Release connector in Redis
      await app.redis.hDel(`charger:${session.chargerId}:connectors`, session.connectorId)

      // Publish completed event
      await app.redis.publish(
        `session:${sessionId}:completed`,
        JSON.stringify({
          sessionId,
          energyKwh: session.energyKwh,
          totalCostInr: session.energyCostInr,
          durationMinutes: session.startedAt
            ? Math.floor((new Date(endedAt).getTime() - new Date(session.startedAt).getTime()) / 60000)
            : 0,
          co2SavedKg: co2Saved,
        })
      )

      // Queue: send session summary notification
      await app.queues.notifications.add('session-complete', {
        userId,
        sessionId,
        chargerName: session.chargerName,
        energyKwh: session.energyKwh,
        totalCostInr: session.energyCostInr,
        co2SavedKg: co2Saved,
      })

      return {
        sessionId,
        energyKwh: session.energyKwh,
        totalCostInr: session.energyCostInr,
        co2SavedKg: co2Saved,
        paymentStatus: session.paymentStatus,
      }
    }
  )

  // ── GET /sessions — Session history ──────────────────────────────────────
  app.get<{ Querystring: { status?: string; limit?: number; offset?: number } }>(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['Sessions'] } },
    async (request) => {
      const userId = request.user.sub
      const { status, limit = 20, offset = 0 } = request.query

      const sessions = await app.sql`
        SELECT
          s.id, s.status, s.energy_kwh, s.energy_cost_inr,
          s.started_at, s.ended_at, s.co2_saved_kg, s.payment_status,
          c.name AS charger_name, c.city,
          v.nickname AS vehicle_nickname, v.make, v.model
        FROM sessions s
        JOIN chargers c ON c.id = s.charger_id
        LEFT JOIN vehicles v ON v.id = s.vehicle_id
        WHERE s.user_id = ${userId}
          ${status ? app.sql`AND s.status = ${status}` : app.sql``}
        ORDER BY s.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `

      return sessions
    }
  )

  // ── OCPP meter value webhook (internal, called by OCPP bridge) ───────────
  app.post<{
    Params: { sessionId: string }
    Body: { energyKwh: number; powerKw: number; socCurrent?: number; ocppTransactionId?: number }
  }>(
    '/:sessionId/meter-value',
    {
      schema: { tags: ['Internal'] },
      config: { requiresInternalAuth: true },
    },
    async (request, reply) => {
      const { sessionId } = request.params
      const { energyKwh, powerKw, socCurrent, ocppTransactionId } = request.body

      const [session] = await app.sql`
        SELECT id, price_per_kwh, charger_id, user_id, status
        FROM sessions WHERE id = ${sessionId}
      `
      if (!session || session.status !== 'charging') {
        return reply.status(404).send({ code: 'NOT_FOUND' })
      }

      const energyCostInr = energyKwh * Number(session.pricePerKwh)

      await app.sql`
        UPDATE sessions SET
          energy_kwh = ${energyKwh},
          energy_cost_inr = ${energyCostInr},
          status = 'charging',
          started_at = COALESCE(started_at, NOW()),
          ${ocppTransactionId ? app.sql`ocpp_transaction_id = ${ocppTransactionId},` : app.sql``}
          ${socCurrent ? app.sql`soc_end = ${socCurrent},` : app.sql``}
          updated_at = NOW()
        WHERE id = ${sessionId}
      `

      const metrics = { sessionId, energyKwh, costSoFarInr: energyCostInr, powerKw, socCurrent }

      // Cache metrics in Redis
      await app.redis.setEx(`session:${sessionId}:metrics`, 60, JSON.stringify(metrics))

      // Publish to Socket.io bridge
      await app.redis.publish(`session:${sessionId}:metrics`, JSON.stringify(metrics))

      return reply.status(200).send({ ok: true })
    }
  )
}
