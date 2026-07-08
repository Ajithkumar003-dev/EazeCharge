import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

const planSchema = z.object({
  message: z.string().min(1).max(1000),
  conversationId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
  voiceAudioUrl: z.string().url().optional(),
  stream: z.boolean().default(true),
})

export async function tripRoutes(app: FastifyInstance) {
  // ── POST /trips/plan — AI trip planner (SSE streaming) ──────────────────
  app.post<{ Body: z.infer<typeof planSchema> }>(
    '/plan',
    { preHandler: [app.authenticate], schema: { tags: ['AI Trip Planner'] } },
    async (request, reply) => {
      const userId = request.user.sub
      const body = planSchema.parse(request.body)

      // Get or create conversation
      let conversationId = body.conversationId
      let conversationHistory: unknown[] = []

      if (conversationId) {
        const [convo] = await app.sql`
          SELECT messages FROM ai_conversations
          WHERE id = ${conversationId} AND user_id = ${userId}
        `
        if (convo) conversationHistory = convo.messages as unknown[]
      }

      // Get user's primary vehicle for context
      let vehicleContext = null
      const vehicleId = body.vehicleId
      if (vehicleId) {
        const [v] = await app.sql`
          SELECT make, model, battery_kwh, max_range_km, connector_types, vehicle_type
          FROM vehicles WHERE id = ${vehicleId} AND user_id = ${userId}
        `
        vehicleContext = v
      } else {
        const [v] = await app.sql`
          SELECT make, model, battery_kwh, max_range_km, connector_types, vehicle_type
          FROM vehicles WHERE user_id = ${userId} AND is_primary = TRUE AND deleted_at IS NULL
          LIMIT 1
        `
        vehicleContext = v
      }

      if (body.stream) {
        // SSE streaming response
        reply.raw.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          'Access-Control-Allow-Origin': '*',
          'X-Accel-Buffering': 'no',
        })

        const sendEvent = (data: Record<string, unknown>) => {
          reply.raw.write(`data: ${JSON.stringify(data)}\n\n`)
        }

        try {
          // Forward to AI service
          const aiServiceUrl = process.env.AI_SERVICE_URL ?? 'http://localhost:8000'
          const aiResponse = await fetch(`${aiServiceUrl}/plan`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Service-Secret': process.env.AI_SERVICE_SECRET!,
            },
            body: JSON.stringify({
              message: body.message,
              conversationHistory: conversationHistory.slice(-10),
              vehicleContext,
              userId,
              conversationId,
            }),
          })

          if (!aiResponse.body) {
            sendEvent({ type: 'error', error: 'AI service unavailable' })
            reply.raw.end()
            return
          }

          const reader = aiResponse.body.getReader()
          const decoder = new TextDecoder()
          let fullResponse = ''

          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            const chunk = decoder.decode(value, { stream: true })
            const lines = chunk.split('\n')

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const eventData = line.slice(6)
                if (eventData === '[DONE]') continue
                try {
                  const parsed = JSON.parse(eventData) as { type: string; content?: string; conversationId?: string }
                  sendEvent(parsed)
                  if (parsed.type === 'text_delta') fullResponse += parsed.content ?? ''
                  if (parsed.type === 'done' && parsed.conversationId) {
                    conversationId = parsed.conversationId
                  }
                } catch { /* skip malformed events */ }
              }
            }
          }

          // Persist conversation
          if (conversationId) {
            const newMessages = [
              ...conversationHistory,
              { role: 'user', content: body.message, timestamp: new Date().toISOString() },
              { role: 'assistant', content: fullResponse, timestamp: new Date().toISOString() },
            ]

            await app.sql`
              INSERT INTO ai_conversations (id, user_id, messages)
              VALUES (${conversationId}, ${userId}, ${JSON.stringify(newMessages)})
              ON CONFLICT (id) DO UPDATE SET
                messages = ${JSON.stringify(newMessages)},
                updated_at = NOW()
            `
          }
        } catch (err) {
          app.log.error({ err }, 'AI service error')
          sendEvent({ type: 'error', error: 'Failed to connect to AI service' })
        }

        reply.raw.end()
        return
      }

      // Non-streaming fallback
      const aiServiceUrl = process.env.AI_SERVICE_URL ?? 'http://localhost:8000'
      const aiResponse = await fetch(`${aiServiceUrl}/plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Secret': process.env.AI_SERVICE_SECRET!,
        },
        body: JSON.stringify({
          message: body.message,
          conversationHistory,
          vehicleContext,
          stream: false,
        }),
      })

      const result = await aiResponse.json()
      return result
    }
  )

  // ── GET /trips — User's saved trips ─────────────────────────────────────
  app.get(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['AI Trip Planner'] } },
    async (request) => {
      const userId = request.user.sub

      const trips = await app.sql`
        SELECT id, title, origin, destination, total_distance_km,
          estimated_duration_min, status, co2_saved_kg, total_charge_cost_inr,
          created_at
        FROM trips WHERE user_id = ${userId}
        ORDER BY created_at DESC
        LIMIT 20
      `

      return trips
    }
  )

  // ── GET /trips/:id — Saved trip detail ───────────────────────────────────
  app.get<{ Params: { tripId: string } }>(
    '/:tripId',
    { preHandler: [app.authenticate], schema: { tags: ['AI Trip Planner'] } },
    async (request, reply) => {
      const { tripId } = request.params
      const userId = request.user.sub

      const [trip] = await app.sql`
        SELECT * FROM trips WHERE id = ${tripId} AND user_id = ${userId}
      `

      if (!trip) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Trip not found' })
      }

      return trip
    }
  )
}
