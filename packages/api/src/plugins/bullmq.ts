import fp from 'fastify-plugin'
import { Queue, Worker } from 'bullmq'
import type { FastifyInstance } from 'fastify'
import { voltScoreWorker } from '../workers/voltScoreWorker'
import { notificationWorker } from '../workers/notificationWorker'
import { chargerSyncWorker } from '../workers/chargerSyncWorker'
import { bookingExpiryWorker } from '../workers/bookingExpiryWorker'

declare module 'fastify' {
  interface FastifyInstance {
    queues: {
      voltScore: Queue
      notifications: Queue
      chargerSync: Queue
      bookingExpiry: Queue
    }
  }
}

export const bullMQPlugin = fp(async (app: FastifyInstance) => {
  const connection = { url: process.env.REDIS_URL! }

  // ── Queues ────────────────────────────────────────────────────────────────
  const voltScoreQueue = new Queue('volt-score', { connection })
  const notificationsQueue = new Queue('notifications', { connection })
  const chargerSyncQueue = new Queue('charger-sync', { connection })
  const bookingExpiryQueue = new Queue('booking-expiry', { connection })

  // ── Workers ───────────────────────────────────────────────────────────────
  const workers: Worker[] = [
    voltScoreWorker(app, connection),
    notificationWorker(app, connection),
    chargerSyncWorker(app, connection),
    bookingExpiryWorker(app, connection),
  ]

  workers.forEach((w) => {
    w.on('failed', (job, err) => {
      app.log.error({ jobName: job?.name, err }, `Worker job failed`)
    })
  })

  // ── Schedule recurring jobs ───────────────────────────────────────────────
  await chargerSyncQueue.add(
    'sync-all-networks',
    {},
    { repeat: { every: 5 * 60 * 1000 }, jobId: 'charger-sync-recurring' }
  )

  app.decorate('queues', {
    voltScore: voltScoreQueue,
    notifications: notificationsQueue,
    chargerSync: chargerSyncQueue,
    bookingExpiry: bookingExpiryQueue,
  })

  app.addHook('onClose', async () => {
    await Promise.all([
      ...workers.map((w) => w.close()),
      voltScoreQueue.close(),
      notificationsQueue.close(),
      chargerSyncQueue.close(),
      bookingExpiryQueue.close(),
    ])
  })
})
