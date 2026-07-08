import type { FastifyInstance } from 'fastify'

export async function notificationRoutes(app: FastifyInstance) {
  // ── POST /notifications/fcm-token — Register FCM device token ──────────
  app.post<{ Body: { token: string; platform: 'ios' | 'android' | 'web' } }>(
    '/fcm-token',
    { preHandler: [app.authenticate], schema: { tags: ['Notifications'] } },
    async (request) => {
      const userId = request.user.sub
      const { token, platform } = request.body

      await app.redis.hSet(`fcm:${userId}`, platform, token)

      return { message: 'Device token registered' }
    }
  )

  // ── GET /notifications/preferences ──────────────────────────────────────
  app.get(
    '/preferences',
    { preHandler: [app.authenticate], schema: { tags: ['Notifications'] } },
    async (request) => {
      const userId = request.user.sub

      const prefs = await app.redis.get(`notif:prefs:${userId}`)
      const defaults = {
        sessionUpdates: true,
        bookingReminders: true,
        voltScoreWarnings: true,
        walletCredits: true,
        marketing: false,
      }

      return prefs ? JSON.parse(prefs) : defaults
    }
  )

  // ── PUT /notifications/preferences ──────────────────────────────────────
  app.put<{ Body: Record<string, boolean> }>(
    '/preferences',
    { preHandler: [app.authenticate], schema: { tags: ['Notifications'] } },
    async (request) => {
      const userId = request.user.sub

      await app.redis.set(`notif:prefs:${userId}`, JSON.stringify(request.body))

      return { message: 'Preferences saved' }
    }
  )
}
