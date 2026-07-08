import { Worker } from 'bullmq'
import type { FastifyInstance } from 'fastify'
import { VOLT_SCORE } from '@eazecharge/shared'

export function voltScoreWorker(
  app: FastifyInstance,
  connection: { url: string }
): Worker {
  return new Worker(
    'volt-score',
    async (job) => {
      const { chargerId } = job.data as { chargerId?: string }

      if (chargerId) {
        await recalculateCharger(app, chargerId)
      } else {
        // Batch recalculate all chargers (scheduled job)
        const chargers = await app.sql<{ id: string }[]>`
          SELECT id FROM chargers WHERE deleted_at IS NULL
        `
        await Promise.allSettled(chargers.map((c) => recalculateCharger(app, c.id)))
      }
    },
    {
      connection,
      concurrency: 10,
      limiter: { max: 50, duration: 1000 },
    }
  )
}

async function recalculateCharger(app: FastifyInstance, chargerId: string): Promise<void> {
  // ── Signal 1: Uptime % (last 30 days from history) ──────────────────────
  const [uptimeData] = await app.sql<[{ uptimePct: number }]>`
    SELECT
      COUNT(*) FILTER (WHERE score > 0) * 100.0 / NULLIF(COUNT(*), 0) AS uptime_pct
    FROM volt_score_history
    WHERE charger_id = ${chargerId}
      AND recorded_at > NOW() - INTERVAL '30 days'
  `
  const uptimeScore = Math.min(100, uptimeData?.uptimePct ?? 50)

  // ── Signal 2: User reports penalty (last 7 days) ─────────────────────────
  const [reportData] = await app.sql<[{ count: number }]>`
    SELECT COUNT(*)::integer AS count
    FROM charger_dead_reports
    WHERE charger_id = ${chargerId}
      AND created_at > NOW() - INTERVAL '7 days'
      AND status != 'resolved'
  `
  const reportCount = reportData?.count ?? 0
  const reportPenalty = Math.min(
    VOLT_SCORE.MAX_REPORT_PENALTY,
    reportCount * VOLT_SCORE.PENALTY_PER_REPORT
  )
  const reportScore = 100 - reportPenalty

  // ── Signal 3: Session success rate (last 7 days) ─────────────────────────
  const [sessionData] = await app.sql<[{ successRate: number }]>`
    SELECT
      COUNT(*) FILTER (WHERE status = 'completed') * 100.0 /
      NULLIF(COUNT(*) FILTER (WHERE status IN ('completed','failed')), 0) AS success_rate
    FROM sessions
    WHERE charger_id = ${chargerId}
      AND created_at > NOW() - INTERVAL '7 days'
  `
  const sessionScore = sessionData?.successRate ?? 70 // default 70 if no data

  // ── Signal 4: Average review rating (last 30 days) ───────────────────────
  const [ratingData] = await app.sql<[{ avgScore: number }]>`
    SELECT AVG(rating) * 20 AS avg_score
    FROM reviews
    WHERE charger_id = ${chargerId}
      AND created_at > NOW() - INTERVAL '30 days'
      AND is_approved = TRUE
      AND deleted_at IS NULL
  `
  const ratingScore = ratingData?.avgScore ?? 60 // default 60 if no reviews

  // ── Weighted VoltScore ───────────────────────────────────────────────────
  const voltScore = Math.round(
    uptimeScore   * VOLT_SCORE.WEIGHTS.UPTIME         +
    reportScore   * VOLT_SCORE.WEIGHTS.USER_REPORTS    +
    sessionScore  * VOLT_SCORE.WEIGHTS.SESSION_SUCCESS +
    ratingScore   * VOLT_SCORE.WEIGHTS.RATINGS
  )

  const color: 'green' | 'yellow' | 'red' =
    voltScore >= VOLT_SCORE.GREEN_THRESHOLD ? 'green' :
    voltScore >= VOLT_SCORE.YELLOW_THRESHOLD ? 'yellow' :
    'red'

  // ── Persist ──────────────────────────────────────────────────────────────
  await app.sql`
    UPDATE chargers SET
      volt_score = ${voltScore},
      volt_score_color = ${color},
      volt_score_updated_at = NOW()
    WHERE id = ${chargerId}
  `

  await app.sql`
    INSERT INTO volt_score_history (
      charger_id, score, uptime_pct, report_count, session_success_rate
    ) VALUES (
      ${chargerId}, ${voltScore}, ${uptimeScore}, ${reportCount}, ${sessionScore}
    )
  `

  // ── Broadcast via Redis pub/sub → Socket.io ──────────────────────────────
  await app.redis.publish(
    `charger:${chargerId}:volt_score`,
    JSON.stringify({ chargerId, voltScore, voltScoreColor: color })
  )

  // ── Notify users if charger is low score and they have an upcoming booking ─
  if (color === 'red') {
    const affectedBookings = await app.sql<{ userId: string; slotStart: Date }[]>`
      SELECT DISTINCT b.user_id, b.slot_start
      FROM bookings b
      WHERE b.charger_id = ${chargerId}
        AND b.status = 'confirmed'
        AND b.slot_start > NOW()
        AND b.slot_start < NOW() + INTERVAL '4 hours'
    `

    for (const booking of affectedBookings) {
      await app.queues.notifications.add('volt-score-warning', {
        userId: booking.userId,
        chargerId,
        voltScore,
        slotStart: booking.slotStart,
      })
    }
  }

  app.log.debug({ chargerId, voltScore, color }, 'VoltScore updated')
}
