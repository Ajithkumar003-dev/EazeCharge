import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import twilio from 'twilio'
import { nanoid } from 'nanoid'
import crypto from 'node:crypto'

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID!,
  process.env.TWILIO_AUTH_TOKEN!
)

const OTP_TTL_SECONDS = 300 // 5 minutes
const OTP_RATE_LIMIT = 5   // per phone per hour

function generateOTP(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

const sendOTPSchema = z.object({
  phone: z.string().regex(/^\+91[6-9]\d{9}$/, 'Invalid Indian phone number (+91XXXXXXXXXX)'),
})

const verifyOTPSchema = z.object({
  phone: z.string().regex(/^\+91[6-9]\d{9}$/),
  otp: z.string().length(6),
  requestId: z.string(),
  dpdpConsent: z.boolean().optional(),
})

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
})

export async function authRoutes(app: FastifyInstance) {
  // ── POST /auth/otp/send ──────────────────────────────────────────────────
  app.post<{ Body: z.infer<typeof sendOTPSchema> }>(
    '/otp/send',
    {
      schema: {
        tags: ['Auth'],
        body: {
          type: 'object',
          required: ['phone'],
          properties: { phone: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const { phone } = sendOTPSchema.parse(request.body)

      // Rate limit: 5 OTP requests per phone per hour
      const rateLimitKey = `otp:rate:${phone}`
      const count = await app.redis.incr(rateLimitKey)
      if (count === 1) await app.redis.expire(rateLimitKey, 3600)
      if (count > OTP_RATE_LIMIT) {
        return reply.status(429).send({ code: 'RATE_LIMITED', message: 'Too many OTP requests. Try again in 1 hour.' })
      }

      const otp = generateOTP()
      const requestId = nanoid(16)

      // Store OTP in Redis with TTL
      await app.redis.setEx(`otp:${requestId}`, OTP_TTL_SECONDS, JSON.stringify({ phone, otp }))

      // Send via Twilio (skip in dev/test)
      if (process.env.NODE_ENV === 'production') {
        await twilioClient.messages.create({
          body: `Your EazeCharge OTP is: ${otp}. Valid for 5 minutes. Do not share with anyone.`,
          from: process.env.TWILIO_PHONE_NUMBER!,
          to: phone,
        })
      } else {
        app.log.info({ phone, otp }, '🔑 DEV MODE: OTP (not sent via SMS)')
      }

      return reply.status(200).send({ requestId, expiresIn: OTP_TTL_SECONDS })
    }
  )

  // ── POST /auth/otp/verify ────────────────────────────────────────────────
  app.post<{ Body: z.infer<typeof verifyOTPSchema> }>(
    '/otp/verify',
    {
      schema: { tags: ['Auth'] },
    },
    async (request, reply) => {
      const { phone, otp, requestId, dpdpConsent } = verifyOTPSchema.parse(request.body)

      // Rate limit OTP verify attempts per requestId to prevent brute-force
      const verifyRateKey = `otp:verify:${requestId}`
      const verifyAttempts = await app.redis.incr(verifyRateKey)
      if (verifyAttempts === 1) await app.redis.expire(verifyRateKey, OTP_TTL_SECONDS)
      if (verifyAttempts > 5) {
        await app.redis.del(`otp:${requestId}`) // invalidate after too many attempts
        return reply.status(429).send({ code: 'TOO_MANY_ATTEMPTS', message: 'Too many failed attempts. Request a new OTP.' })
      }

      const stored = await app.redis.get(`otp:${requestId}`)
      if (!stored) {
        return reply.status(401).send({ code: 'OTP_EXPIRED', message: 'OTP expired or invalid request ID' })
      }

      const { phone: storedPhone, otp: storedOtp } = JSON.parse(stored) as { phone: string; otp: string }

      // Use timing-safe comparison to prevent timing attacks
      const otpMatch = crypto.timingSafeEqual(Buffer.from(storedOtp), Buffer.from(otp))
      if (storedPhone !== phone || !otpMatch) {
        return reply.status(401).send({ code: 'OTP_INVALID', message: 'Invalid OTP' })
      }

      // OTP valid — delete it and the rate limit key
      await app.redis.del(`otp:${requestId}`)
      await app.redis.del(verifyRateKey)

      // Find or create user
      let [user] = await app.sql<{ id: string; name: string; role: string; isNewUser?: boolean }[]>`
        SELECT id, name, role, FALSE as is_new_user FROM users
        WHERE phone = ${phone} AND deleted_at IS NULL
      `

      let isNewUser = false

      if (!user) {
        isNewUser = true
        const [created] = await app.sql<{ id: string; name: string; role: string }[]>`
          INSERT INTO users (phone, is_verified, dpdp_consent, dpdp_consent_at, last_login_at)
          VALUES (${phone}, TRUE, ${dpdpConsent ?? false}, ${dpdpConsent ? new Date().toISOString() : null}, NOW())
          RETURNING id, name, role
        `
        user = created!
      } else {
        await app.sql`
          UPDATE users SET
            last_login_at = NOW(),
            dpdp_consent = COALESCE(${dpdpConsent ?? null}::boolean, dpdp_consent),
            dpdp_consent_at = CASE
              WHEN ${dpdpConsent ?? false} = TRUE AND dpdp_consent = FALSE THEN NOW()
              ELSE dpdp_consent_at
            END
          WHERE id = ${user.id}
        `
      }

      // Generate tokens
      const accessToken = app.jwt.sign({ sub: user.id, role: user.role })
      const refreshToken = nanoid(64)

      // Store refresh token in Redis (30 days)
      await app.redis.setEx(`refresh:${refreshToken}`, 30 * 24 * 3600, user.id)

      return reply.status(200).send({
        accessToken,
        refreshToken,
        expiresIn: 900, // 15 minutes
        user: { id: user.id, name: user.name, role: user.role, isNewUser },
      })
    }
  )

  // ── POST /auth/token/refresh ─────────────────────────────────────────────
  app.post<{ Body: z.infer<typeof refreshSchema> }>(
    '/token/refresh',
    {
      schema: { tags: ['Auth'] },
    },
    async (request, reply) => {
      const { refreshToken } = refreshSchema.parse(request.body)

      const userId = await app.redis.get(`refresh:${refreshToken}`)
      if (!userId) {
        return reply.status(401).send({ code: 'REFRESH_INVALID', message: 'Invalid or expired refresh token' })
      }

      const [user] = await app.sql<{ id: string; role: string }[]>`
        SELECT id, role FROM users WHERE id = ${userId} AND deleted_at IS NULL
      `

      if (!user) {
        return reply.status(401).send({ code: 'USER_NOT_FOUND', message: 'User not found' })
      }

      const accessToken = app.jwt.sign({ sub: user.id, role: user.role })

      return reply.status(200).send({ accessToken, expiresIn: 900 })
    }
  )

  // ── POST /auth/logout ────────────────────────────────────────────────────
  app.post(
    '/logout',
    { preHandler: [app.authenticate], schema: { tags: ['Auth'] } },
    async (request, reply) => {
      const body = request.body as { refreshToken?: string }
      if (body?.refreshToken) {
        await app.redis.del(`refresh:${body.refreshToken}`)
      }
      return reply.status(200).send({ message: 'Logged out' })
    }
  )
}
