import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

const createVehicleSchema = z.object({
  nickname: z.string().max(50).optional(),
  make: z.string().min(1).max(50),
  model: z.string().min(1).max(100),
  year: z.number().int().min(2000).max(2030).optional(),
  vehicleType: z.enum(['car', 'bike', 'three_wheeler']),
  batteryKwh: z.number().positive().optional(),
  maxRangeKm: z.number().int().positive().optional(),
  connectorTypes: z.array(z.string()).default([]),
  color: z.string().max(30).optional(),
  registration: z.string().max(20).optional(),
})

export async function vehicleRoutes(app: FastifyInstance) {
  // ── GET /vehicles/catalog — Indian EV database ──────────────────────────
  app.get<{ Querystring: { q?: string; vehicle_type?: string } }>(
    '/catalog',
    { schema: { tags: ['Vehicles'] } },
    async (request) => {
      const { q, vehicle_type } = request.query

      const results = await app.sql`
        SELECT
          make, model,
          CONCAT(year_from, CASE WHEN year_to IS NOT NULL THEN '–' || year_to ELSE '+' END) AS year_range,
          vehicle_type, battery_kwh, max_range_km, connector_types, image_url
        FROM vehicle_catalog
        WHERE 1=1
          ${q ? app.sql`AND (make ILIKE ${'%' + q + '%'} OR model ILIKE ${'%' + q + '%'})` : app.sql``}
          ${vehicle_type ? app.sql`AND vehicle_type = ${vehicle_type}` : app.sql``}
        ORDER BY make, model
        LIMIT 50
      `

      return results
    }
  )

  // ── GET /vehicles — User's vehicles ─────────────────────────────────────
  app.get(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['Vehicles'] } },
    async (request) => {
      const userId = request.user.sub

      const vehicles = await app.sql`
        SELECT id, nickname, make, model, year, vehicle_type, battery_kwh,
          max_range_km, connector_types, color, registration, is_primary,
          created_at
        FROM vehicles
        WHERE user_id = ${userId} AND deleted_at IS NULL
        ORDER BY is_primary DESC, created_at ASC
      `

      return { vehicles }
    }
  )

  // ── POST /vehicles — Add vehicle ─────────────────────────────────────────
  app.post<{ Body: z.infer<typeof createVehicleSchema> }>(
    '/',
    { preHandler: [app.authenticate], schema: { tags: ['Vehicles'] } },
    async (request, reply) => {
      const userId = request.user.sub
      const body = createVehicleSchema.parse(request.body)

      // If user has no vehicles yet, auto-fill from catalog
      let batteryKwh = body.batteryKwh
      let maxRangeKm = body.maxRangeKm
      let connectorTypes = body.connectorTypes

      if (!batteryKwh || !maxRangeKm) {
        const [catalog] = await app.sql`
          SELECT battery_kwh, max_range_km, connector_types
          FROM vehicle_catalog
          WHERE make ILIKE ${body.make} AND model ILIKE ${body.model}
          LIMIT 1
        `
        if (catalog) {
          batteryKwh = batteryKwh ?? catalog.batteryKwh
          maxRangeKm = maxRangeKm ?? catalog.maxRangeKm
          connectorTypes = connectorTypes.length ? connectorTypes : catalog.connectorTypes
        }
      }

      // Count existing vehicles to set is_primary
      const [{ count }] = await app.sql<[{ count: number }]>`
        SELECT COUNT(*)::integer AS count FROM vehicles
        WHERE user_id = ${userId} AND deleted_at IS NULL
      `

      const isPrimary = Number(count) === 0

      const [vehicle] = await app.sql`
        INSERT INTO vehicles (
          user_id, nickname, make, model, year, vehicle_type,
          battery_kwh, max_range_km, connector_types, color, registration, is_primary
        ) VALUES (
          ${userId}, ${body.nickname ?? null}, ${body.make}, ${body.model},
          ${body.year ?? null}, ${body.vehicleType},
          ${batteryKwh ?? null}, ${maxRangeKm ?? null},
          ${connectorTypes}, ${body.color ?? null},
          ${body.registration ?? null}, ${isPrimary}
        )
        RETURNING id, nickname, make, model, vehicle_type, battery_kwh, max_range_km, connector_types, is_primary
      `

      return reply.status(201).send(vehicle)
    }
  )

  // ── PATCH /vehicles/:id — Update vehicle ─────────────────────────────────
  app.patch<{ Params: { vehicleId: string }; Body: Partial<z.infer<typeof createVehicleSchema>> }>(
    '/:vehicleId',
    { preHandler: [app.authenticate], schema: { tags: ['Vehicles'] } },
    async (request, reply) => {
      const { vehicleId } = request.params
      const userId = request.user.sub
      const body = request.body

      const [existing] = await app.sql`
        SELECT id FROM vehicles WHERE id = ${vehicleId} AND user_id = ${userId} AND deleted_at IS NULL
      `
      if (!existing) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Vehicle not found' })
      }

      const [updated] = await app.sql`
        UPDATE vehicles SET
          nickname = COALESCE(${body.nickname ?? null}, nickname),
          color = COALESCE(${body.color ?? null}, color),
          registration = COALESCE(${body.registration ?? null}, registration),
          updated_at = NOW()
        WHERE id = ${vehicleId}
        RETURNING *
      `

      return updated
    }
  )

  // ── POST /vehicles/:id/set-primary ───────────────────────────────────────
  app.post<{ Params: { vehicleId: string } }>(
    '/:vehicleId/set-primary',
    { preHandler: [app.authenticate], schema: { tags: ['Vehicles'] } },
    async (request, reply) => {
      const { vehicleId } = request.params
      const userId = request.user.sub

      await app.sql`UPDATE vehicles SET is_primary = FALSE WHERE user_id = ${userId}`
      const [vehicle] = await app.sql`
        UPDATE vehicles SET is_primary = TRUE, updated_at = NOW()
        WHERE id = ${vehicleId} AND user_id = ${userId}
        RETURNING id, make, model, is_primary
      `

      if (!vehicle) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Vehicle not found' })
      }

      return vehicle
    }
  )

  // ── DELETE /vehicles/:id ──────────────────────────────────────────────────
  app.delete<{ Params: { vehicleId: string } }>(
    '/:vehicleId',
    { preHandler: [app.authenticate], schema: { tags: ['Vehicles'] } },
    async (request, reply) => {
      const { vehicleId } = request.params
      const userId = request.user.sub

      await app.sql`
        UPDATE vehicles SET deleted_at = NOW()
        WHERE id = ${vehicleId} AND user_id = ${userId}
      `

      return reply.status(204).send()
    }
  )
}
