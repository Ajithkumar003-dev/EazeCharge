import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email().optional(),
  preferredLang: z.string().length(2).optional(),
  avatarUrl: z.string().url().optional(),
})

export async function userRoutes(app: FastifyInstance) {
  // ── GET /users/me ────────────────────────────────────────────────────────
  app.get(
    '/me',
    { preHandler: [app.authenticate], schema: { tags: ['Users'] } },
    async (request) => {
      const userId = request.user.sub

      const [user] = await app.sql`
        SELECT
          u.id, u.phone, u.email, u.name, u.avatar_url, u.preferred_lang,
          u.role, u.wallet_balance, u.rfid_card_id, u.is_verified,
          u.created_at,
          (SELECT COUNT(*)::integer FROM sessions s WHERE s.user_id = u.id AND s.status = 'completed') AS total_sessions,
          (SELECT COALESCE(SUM(s.energy_kwh), 0) FROM sessions s WHERE s.user_id = u.id AND s.status = 'completed') AS total_kwh,
          (SELECT COALESCE(SUM(s.co2_saved_kg), 0) FROM sessions s WHERE s.user_id = u.id AND s.status = 'completed') AS total_co2_saved_kg,
          (SELECT COALESCE(SUM(p.amount_inr), 0) FROM payments p WHERE p.user_id = u.id AND p.status = 'captured') AS total_spent_inr
        FROM users u
        WHERE u.id = ${userId} AND u.deleted_at IS NULL
      `

      return user
    }
  )

  // ── PATCH /users/me ──────────────────────────────────────────────────────
  app.patch<{ Body: z.infer<typeof updateProfileSchema> }>(
    '/me',
    { preHandler: [app.authenticate], schema: { tags: ['Users'] } },
    async (request) => {
      const userId = request.user.sub
      const body = updateProfileSchema.parse(request.body)

      const [updated] = await app.sql`
        UPDATE users SET
          name = COALESCE(${body.name ?? null}, name),
          email = COALESCE(${body.email ?? null}, email),
          preferred_lang = COALESCE(${body.preferredLang ?? null}, preferred_lang),
          avatar_url = COALESCE(${body.avatarUrl ?? null}, avatar_url),
          updated_at = NOW()
        WHERE id = ${userId}
        RETURNING id, name, email, preferred_lang, avatar_url
      `

      return updated
    }
  )

  // ── DELETE /users/me — DPDP data deletion ────────────────────────────────
  app.delete(
    '/me',
    { preHandler: [app.authenticate], schema: { tags: ['Users'] } },
    async (request, reply) => {
      const userId = request.user.sub

      // Soft delete — anonymize PII (DPDP Bill 2023 compliance)
      await app.sql`
        UPDATE users SET
          phone = NULL,
          email = NULL,
          name = 'Deleted User',
          avatar_url = NULL,
          rfid_card_id = NULL,
          deleted_at = NOW()
        WHERE id = ${userId}
      `

      return reply.status(200).send({ message: 'Account deleted and data anonymized per DPDP 2023' })
    }
  )

  // ── GET /users/me/notifications ──────────────────────────────────────────
  app.get<{ Querystring: { unread_only?: boolean; limit?: number } }>(
    '/me/notifications',
    { preHandler: [app.authenticate], schema: { tags: ['Users'] } },
    async (request) => {
      const userId = request.user.sub
      const { unread_only = false, limit = 30 } = request.query

      const notifications = await app.sql`
        SELECT id, type, title, body, data, channel, is_read, created_at
        FROM notifications
        WHERE user_id = ${userId}
          ${unread_only ? app.sql`AND is_read = FALSE` : app.sql``}
        ORDER BY created_at DESC
        LIMIT ${limit}
      `

      return notifications
    }
  )

  // ── POST /users/me/notifications/read-all ────────────────────────────────
  app.post(
    '/me/notifications/read-all',
    { preHandler: [app.authenticate], schema: { tags: ['Users'] } },
    async (request) => {
      const userId = request.user.sub

      await app.sql`
        UPDATE notifications SET is_read = TRUE, read_at = NOW()
        WHERE user_id = ${userId} AND is_read = FALSE
      `

      return { message: 'All notifications marked as read' }
    }
  )

  // ── GET /users/me/impact — Carbon + green stats ──────────────────────────
  app.get(
    '/me/impact',
    { preHandler: [app.authenticate], schema: { tags: ['Users'] } },
    async (request) => {
      const userId = request.user.sub

      const [impact] = await app.sql`
        SELECT
          COALESCE(SUM(s.co2_saved_kg), 0) AS total_co2_kg,
          COALESCE(SUM(s.energy_kwh), 0) AS total_energy_kwh,
          COUNT(*)::integer AS total_sessions,
          COALESCE(SUM(s.co2_saved_kg) / 22, 0) AS trees_equivalent,
          COALESCE(SUM(s.co2_saved_kg) / 0.21, 0) AS km_equivalent_petrol_saved
        FROM sessions s
        WHERE s.user_id = ${userId} AND s.status = 'completed'
      `

      const [monthly] = await app.sql`
        SELECT
          COALESCE(SUM(s.co2_saved_kg), 0) AS monthly_co2_kg,
          COALESCE(SUM(s.energy_kwh), 0) AS monthly_kwh,
          COUNT(*)::integer AS monthly_sessions
        FROM sessions s
        WHERE s.user_id = ${userId}
          AND s.status = 'completed'
          AND s.started_at > DATE_TRUNC('month', NOW())
      `

      return { total: impact, thisMonth: monthly }
    }
  )
}
