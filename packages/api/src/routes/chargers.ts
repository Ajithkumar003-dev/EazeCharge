import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

const nearbySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius_km: z.coerce.number().min(0.1).max(100).default(10),
  connector_types: z.string().optional(), // comma-separated
  min_power_kw: z.coerce.number().optional(),
  max_price_per_kwh: z.coerce.number().optional(),
  operator: z.string().optional(),
  status: z.enum(['available', 'occupied', 'offline', 'maintenance']).optional(),
  vehicle_type: z.enum(['car', 'bike', 'universal']).optional(),
  min_volt_score: z.coerce.number().min(0).max(100).default(0),
  sort: z.enum(['distance', 'volt_score', 'rating', 'price']).default('distance'),
  limit: z.coerce.number().min(1).max(100).default(20),
  cursor: z.string().optional(),
})

const reportSchema = z.object({
  reason: z.enum(['not_working', 'cable_damaged', 'app_issue', 'wrong_location', 'slow_charging', 'other']),
  notes: z.string().max(500).optional(),
  photoUrl: z.string().url().optional(),
})

export async function chargerRoutes(app: FastifyInstance) {
  // ── GET /chargers — Discovery with PostGIS ───────────────────────────────
  app.get<{ Querystring: z.infer<typeof nearbySchema> }>(
    '/',
    { schema: { tags: ['Chargers'] } },
    async (request) => {
      const q = nearbySchema.parse(request.query)

      const connectorFilter = q.connector_types
        ? q.connector_types.split(',').map((c) => c.trim())
        : null

      // Build ORDER BY based on sort param
      const orderClause = {
        distance:   `ST_Distance(c.location::geography, ST_MakePoint(${q.lng}, ${q.lat})::geography) ASC`,
        volt_score: `c.volt_score DESC`,
        rating:     `c.avg_rating DESC NULLS LAST`,
        price:      `(SELECT MIN((conn->>'pricePerKwh')::numeric) FROM jsonb_array_elements(c.connectors) conn) ASC NULLS LAST`,
      }[q.sort]

      const chargers = await app.sql`
        SELECT
          c.id,
          c.name,
          c.operator,
          ST_X(c.location::geometry) AS lng,
          ST_Y(c.location::geometry) AS lat,
          c.address,
          c.city,
          c.state,
          c.status,
          c.total_connectors,
          c.available_connectors,
          c.connectors,
          c.volt_score,
          c.volt_score_color,
          c.is_fast_charger,
          c.vehicle_types,
          c.photos,
          c.avg_rating,
          c.total_reviews,
          ROUND(
            ST_Distance(c.location::geography, ST_MakePoint(${q.lng}, ${q.lat})::geography) / 1000.0,
            2
          ) AS distance_km
        FROM chargers c
        WHERE c.deleted_at IS NULL
          AND ST_DWithin(
            c.location::geography,
            ST_MakePoint(${q.lng}, ${q.lat})::geography,
            ${q.radius_km * 1000}
          )
          AND c.volt_score >= ${q.min_volt_score}
          ${q.status ? app.sql`AND c.status = ${q.status}` : app.sql``}
          ${q.operator ? app.sql`AND c.operator ILIKE ${'%' + q.operator + '%'}` : app.sql``}
          ${q.min_power_kw ? app.sql`AND EXISTS (
            SELECT 1 FROM jsonb_array_elements(c.connectors) conn
            WHERE (conn->>'powerKw')::numeric >= ${q.min_power_kw}
          )` : app.sql``}
          ${q.vehicle_type && q.vehicle_type !== 'universal'
            ? app.sql`AND ${q.vehicle_type} = ANY(c.vehicle_types)`
            : app.sql``}
          ${connectorFilter
            ? app.sql`AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(c.connectors) conn
              WHERE conn->>'type' = ANY(${connectorFilter})
            )` : app.sql``}
        ORDER BY ${app.sql.unsafe(orderClause!)}
        LIMIT ${q.limit + 1}
      `

      // Cursor-based pagination — encode the last item's id as cursor
      const hasMore = chargers.length > q.limit
      const data = chargers.slice(0, q.limit)
      const lastItem = data[data.length - 1]
      const nextCursor = hasMore && lastItem ? Buffer.from(String(lastItem.id)).toString('base64') : null

      return {
        data: data.map((c) => ({
          ...c,
          location: { lat: c.lat, lng: c.lng },
        })),
        nextCursor,
        total: data.length,
      }
    }
  )

  // ── GET /chargers/:id — Full detail ─────────────────────────────────────
  app.get<{ Params: { chargerId: string } }>(
    '/:chargerId',
    { schema: { tags: ['Chargers'] } },
    async (request, reply) => {
      const { chargerId } = request.params

      const [charger] = await app.sql`
        SELECT
          c.*,
          ST_X(c.location::geometry) AS lng,
          ST_Y(c.location::geometry) AS lat,
          (
            SELECT COUNT(*) FROM sessions s
            WHERE s.charger_id = c.id AND s.status = 'charging'
          ) AS currently_charging_count,
          (
            SELECT AVG(
              EXTRACT(EPOCH FROM (s.ended_at - s.started_at)) / 60
            )::integer
            FROM sessions s
            WHERE s.charger_id = c.id
              AND s.status = 'completed'
              AND s.started_at > NOW() - INTERVAL '7 days'
          ) AS avg_session_min
        FROM chargers c
        WHERE c.id = ${chargerId} AND c.deleted_at IS NULL
      `

      if (!charger) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Charger not found' })
      }

      // Fetch recent reviews
      const reviews = await app.sql`
        SELECT
          r.id, r.rating, r.body, r.tips, r.photos, r.video_url, r.likes,
          r.created_at,
          u.name AS user_name, u.avatar_url AS user_avatar_url
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.charger_id = ${chargerId}
          AND r.is_approved = TRUE
          AND r.deleted_at IS NULL
        ORDER BY r.created_at DESC
        LIMIT 5
      `

      // Get check-ins (currently at station)
      const checkIns = await app.sql`
        SELECT ci.created_at, u.name, u.avatar_url,
          v.vehicle_type
        FROM check_ins ci
        JOIN users u ON u.id = ci.user_id
        LEFT JOIN sessions s ON s.id = ci.session_id
        LEFT JOIN vehicles v ON v.id = s.vehicle_id
        WHERE ci.charger_id = ${chargerId}
          AND ci.created_at > NOW() - INTERVAL '4 hours'
          AND ci.is_public = TRUE
        ORDER BY ci.created_at DESC
        LIMIT 10
      `

      return {
        ...charger,
        location: { lat: charger.lat, lng: charger.lng },
        recentReviews: reviews,
        currentlyChargingFeed: checkIns,
      }
    }
  )

  // ── POST /chargers/:id/reports — Dead charger report ────────────────────
  app.post<{ Params: { chargerId: string }; Body: z.infer<typeof reportSchema> }>(
    '/:chargerId/reports',
    { preHandler: [app.authenticate], schema: { tags: ['Chargers'] } },
    async (request, reply) => {
      const { chargerId } = request.params
      const userId = request.user.sub
      const body = reportSchema.parse(request.body)

      // Check charger exists
      const [charger] = await app.sql`SELECT id FROM chargers WHERE id = ${chargerId} AND deleted_at IS NULL`
      if (!charger) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Charger not found' })
      }

      const [report] = await app.sql`
        INSERT INTO charger_dead_reports (charger_id, user_id, reason, notes, photo_url)
        VALUES (${chargerId}, ${userId}, ${body.reason}, ${body.notes ?? null}, ${body.photoUrl ?? null})
        RETURNING id
      `

      // Queue VoltScore recalculation (near-real-time, delay 30s)
      await app.queues.voltScore.add(
        'recalculate',
        { chargerId },
        { delay: 30_000, priority: 1 }
      )

      return reply.status(201).send({
        reportId: report!.id,
        message: 'Report submitted. VoltScore will be updated shortly.',
      })
    }
  )

  // ── GET /chargers/:id/availability — Slot availability grid ─────────────
  app.get<{ Params: { chargerId: string }; Querystring: { date?: string } }>(
    '/:chargerId/availability',
    { schema: { tags: ['Chargers'] } },
    async (request) => {
      const { chargerId } = request.params
      const date = request.query.date ?? new Date().toISOString().split('T')[0]

      const bookings = await app.sql`
        SELECT connector_id, slot_start, slot_end, status
        FROM bookings
        WHERE charger_id = ${chargerId}
          AND DATE(slot_start) = ${date}
          AND status = 'confirmed'
        ORDER BY slot_start
      `

      const sessions = await app.sql`
        SELECT connector_id, started_at, ended_at, status
        FROM sessions
        WHERE charger_id = ${chargerId}
          AND DATE(COALESCE(started_at, created_at)) = ${date}
          AND status IN ('charging', 'completed')
        ORDER BY started_at
      `

      return { bookings, sessions, date }
    }
  )

  // ── GET /chargers/search — Full-text + location search ──────────────────
  app.get<{ Querystring: { q: string; lat?: number; lng?: number } }>(
    '/search',
    { schema: { tags: ['Chargers'] } },
    async (request) => {
      const { q, lat, lng } = request.query

      const results = await app.sql`
        SELECT
          c.id, c.name, c.operator, c.city, c.address,
          c.status, c.volt_score, c.volt_score_color,
          ST_X(c.location::geometry) AS lng,
          ST_Y(c.location::geometry) AS lat
          ${lat && lng ? app.sql`,
            ROUND(ST_Distance(
              c.location::geography,
              ST_MakePoint(${lng}, ${lat})::geography
            ) / 1000.0, 2) AS distance_km` : app.sql``}
        FROM chargers c
        WHERE c.deleted_at IS NULL
          AND (
            c.name ILIKE ${'%' + q + '%'}
            OR c.operator ILIKE ${'%' + q + '%'}
            OR c.city ILIKE ${'%' + q + '%'}
            OR c.address ILIKE ${'%' + q + '%'}
          )
        ORDER BY c.volt_score DESC
        LIMIT 10
      `

      return results.map((c) => ({ ...c, location: { lat: c.lat, lng: c.lng } }))
    }
  )
}
