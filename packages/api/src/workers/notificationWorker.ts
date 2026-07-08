import { Worker } from 'bullmq'
import admin from 'firebase-admin'
import type { FastifyInstance } from 'fastify'

// Initialize Firebase Admin
let firebaseInitialized = false
function initFirebase() {
  if (!firebaseInitialized && process.env.FIREBASE_PROJECT_ID) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      }),
    })
    firebaseInitialized = true
  }
}

interface NotificationJobData {
  userId: string
  title?: string
  body?: string
  data?: Record<string, string>
  sessionId?: string
  bookingId?: string
  chargerId?: string
  chargerName?: string
  energyKwh?: number
  totalCostInr?: number
  co2SavedKg?: number
  voltScore?: number
  slotStart?: string
  confirmationCode?: string
}

export function notificationWorker(
  app: FastifyInstance,
  connection: { url: string }
): Worker {
  initFirebase()

  return new Worker(
    'notifications',
    async (job) => {
      const data = job.data as NotificationJobData
      const jobName = job.name

      let title = ''
      let body = ''
      let notifData: Record<string, string> = {}

      switch (jobName) {
        case 'session-complete':
          title = '⚡ Charging Complete!'
          body = `${data.energyKwh?.toFixed(1)} kWh charged at ${data.chargerName}. Total: ₹${data.totalCostInr?.toFixed(0)}. CO₂ saved: ${data.co2SavedKg?.toFixed(2)} kg 🌱`
          notifData = {
            type: 'session_end',
            sessionId: data.sessionId ?? '',
          }
          break

        case 'booking-confirmed':
          title = '✅ Slot Booked!'
          body = `Your charging slot is confirmed. Code: ${data.confirmationCode}`
          notifData = { type: 'booking_confirmed', bookingId: data.bookingId ?? '' }
          break

        case 'slot-reminder':
          title = '🔌 Charging Slot in 10 mins'
          body = `Your slot at ${data.chargerName ?? 'the station'} starts soon!`
          notifData = { type: 'slot_reminder', bookingId: data.bookingId ?? '' }
          break

        case 'queue-reminder':
          title = '🕐 Your Queue Slot is Near'
          body = `You're next in queue at the charging station!`
          notifData = { type: 'queue_update', bookingId: data.bookingId ?? '' }
          break

        case 'volt-score-warning':
          title = '⚠️ Low VoltScore Alert'
          body = `Charger health score dropped to ${data.voltScore}/100 before your booking. Check alternatives.`
          notifData = { type: 'low_volt_warning', chargerId: data.chargerId ?? '' }
          break

        case 'wallet-cashback':
          title = '💰 Cashback Credited!'
          body = `₹${data.totalCostInr} cashback added to your EazeCharge Wallet!`
          notifData = { type: 'wallet_credit' }
          break

        default:
          title = data.title ?? 'EazeCharge'
          body = data.body ?? ''
          notifData = data.data ?? {}
      }

      // Save to DB
      await app.sql`
        INSERT INTO notifications (user_id, type, title, body, data, channel)
        VALUES (${data.userId}, ${notifData.type ?? jobName}, ${title}, ${body}, ${JSON.stringify(notifData)}, 'push')
      `

      // Send push via FCM
      const tokens = await app.redis.hGetAll(`fcm:${data.userId}`)
      const tokenList = Object.values(tokens).filter(Boolean)

      if (tokenList.length > 0 && firebaseInitialized) {
        try {
          await admin.messaging().sendEachForMulticast({
            tokens: tokenList,
            notification: { title, body },
            data: notifData,
            android: {
              priority: 'high',
              notification: { channelId: 'eazecharge_main', sound: 'default' },
            },
            apns: {
              payload: { aps: { sound: 'default', badge: 1 } },
            },
          })
        } catch (err) {
          app.log.warn({ err, userId: data.userId }, 'FCM push failed (non-critical)')
        }
      }
    },
    { connection, concurrency: 20 }
  )
}
