import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().max(1000).optional(),
  tips: z.string().max(280).optional(),
  sessionId: z.string().uuid().optional(),
  photos: z.array(z.string().url()).max(5).default([]),
})

export async function reviewRoutes(app: FastifyInstance) {
  // ── POST /reviews/:chargerId ──────────────────────────────────────────────
  app.post<{ Params: { chargerId: string }; Body: z.infer<typeof createReviewSchema> }>(
    '/:chargerId',
    { preHandler: [app.authenticate], schema: { tags: ['Reviews'] } },
    async (request, reply) => {
      const { chargerId } = request.params
      const userId = request.user.sub
      const body = createReviewSchema.parse(request.body)

      // Verify charger exists
      const [charger] = await app.sql`SELECT id FROM chargers WHERE id = ${chargerId} AND deleted_at IS NULL`
      if (!charger) {
        return reply.status(404).send({ code: 'NOT_FOUND', message: 'Charger not found' })
      }

      // If sessionId provided, verify user owns that session at this charger
      if (body.sessionId) {
        const [session] = await app.sql`
          SELECT id FROM sessions
          WHERE id = ${body.sessionId} AND user_id = ${userId} AND charger_id = ${chargerId}
        `
        if (!session) {
          return reply.status(403).send({ code: 'FORBIDDEN', message: 'Session not associated with this charger' })
        }
      }

      const [review] = await app.sql`
        INSERT INTO reviews (user_id, charger_id, session_id, rating, body, tips, photos)
        VALUES (
          ${userId}, ${chargerId}, ${body.sessionId ?? null},
          ${body.rating}, ${body.body ?? null}, ${body.tips ?? null}, ${body.photos}
        )
        RETURNING id, rating, body, tips, created_at
      `

      // Update charger aggregate rating
      await app.sql`
        UPDATE chargers SET
          avg_rating = (
            SELECT AVG(rating) FROM reviews
            WHERE charger_id = ${chargerId} AND is_approved = TRUE AND deleted_at IS NULL
          ),
          total_reviews = (
            SELECT COUNT(*) FROM reviews
            WHERE charger_id = ${chargerId} AND is_approved = TRUE AND deleted_at IS NULL
          )
        WHERE id = ${chargerId}
      `

      return reply.status(201).send({
        ...review,
        message: 'Review submitted and pending moderation',
      })
    }
  )

  // ── GET /reviews/:chargerId ───────────────────────────────────────────────
  app.get<{
    Params: { chargerId: string }
    Querystring: { sort?: string; limit?: number; offset?: number }
  }>(
    '/:chargerId',
    { schema: { tags: ['Reviews'] } },
    async (request) => {
      const { chargerId } = request.params
      const { sort = 'recent', limit = 20, offset = 0 } = request.query

      const orderMap: Record<string, string> = {
        recent:      'r.created_at DESC',
        rating_high: 'r.rating DESC',
        rating_low:  'r.rating ASC',
        helpful:     'r.likes DESC',
      }

      const reviews = await app.sql`
        SELECT
          r.id, r.rating, r.body, r.tips, r.photos, r.video_url,
          r.likes, r.created_at,
          u.name AS user_name, u.avatar_url AS user_avatar_url
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.charger_id = ${chargerId}
          AND r.is_approved = TRUE
          AND r.deleted_at IS NULL
        ORDER BY ${app.sql.unsafe(orderMap[sort] ?? 'r.created_at DESC')}
        LIMIT ${limit} OFFSET ${offset}
      `

      const [summary] = await app.sql`
        SELECT
          ROUND(AVG(rating), 1) AS average_rating,
          COUNT(*)::integer AS total_reviews,
          COUNT(*) FILTER (WHERE rating = 5)::integer AS five_star,
          COUNT(*) FILTER (WHERE rating = 4)::integer AS four_star,
          COUNT(*) FILTER (WHERE rating = 3)::integer AS three_star,
          COUNT(*) FILTER (WHERE rating = 2)::integer AS two_star,
          COUNT(*) FILTER (WHERE rating = 1)::integer AS one_star
        FROM reviews
        WHERE charger_id = ${chargerId} AND is_approved = TRUE AND deleted_at IS NULL
      `

      return { summary, reviews }
    }
  )

  // ── POST /reviews/:id/like ────────────────────────────────────────────────
  app.post<{ Params: { reviewId: string } }>(
    '/:reviewId/like',
    { preHandler: [app.authenticate], schema: { tags: ['Reviews'] } },
    async (request, reply) => {
      const { reviewId } = request.params

      const [review] = await app.sql`
        UPDATE reviews SET likes = likes + 1
        WHERE id = ${reviewId}
        RETURNING id, likes
      `

      if (!review) {
        return reply.status(404).send({ code: 'NOT_FOUND' })
      }

      return review
    }
  )
}
