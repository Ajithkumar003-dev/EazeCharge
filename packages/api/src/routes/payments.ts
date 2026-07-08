import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import Razorpay from 'razorpay'
import crypto from 'node:crypto'

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
})

const createOrderSchema = z.object({
  amountInr: z.number().positive(),
  method: z.enum(['upi', 'card', 'netbanking', 'wallet', 'crypto']),
  referenceId: z.string(),
  referenceType: z.enum(['session', 'booking', 'wallet_topup']),
  cryptoCurrency: z.enum(['BTC', 'ETH', 'USDT']).optional(),
})

const walletTopupSchema = z.object({
  amountInr: z.number().min(100).max(10000),
  paymentMethod: z.enum(['upi', 'card', 'netbanking']),
})

// Cashback tiers
function getCashbackPct(amountInr: number): number {
  if (amountInr >= 5000) return 5
  if (amountInr >= 2000) return 3
  if (amountInr >= 500) return 2
  return 1
}

export async function paymentRoutes(app: FastifyInstance) {
  // ── POST /payments/create-order ──────────────────────────────────────────
  app.post<{ Body: z.infer<typeof createOrderSchema> }>(
    '/create-order',
    { preHandler: [app.authenticate], schema: { tags: ['Payments'] } },
    async (request, reply) => {
      const userId = request.user.sub
      const body = createOrderSchema.parse(request.body)

      let paymentOrderResult: Record<string, unknown> = {}

      if (body.method === 'crypto') {
        if (!body.cryptoCurrency) {
          return reply.status(400).send({ code: 'MISSING_CRYPTO', message: 'cryptoCurrency required for crypto payments' })
        }

        // NOWPayments integration
        const nowpaymentsResponse = await fetch('https://api.nowpayments.io/v1/payment', {
          method: 'POST',
          headers: {
            'x-api-key': process.env.NOWPAYMENTS_API_KEY!,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            price_amount: body.amountInr,
            price_currency: 'inr',
            pay_currency: body.cryptoCurrency.toLowerCase(),
            order_id: `EC-${body.referenceId}`,
            order_description: `EazeCharge ${body.referenceType}`,
          }),
        })

        if (!nowpaymentsResponse.ok) {
          const errBody = await nowpaymentsResponse.text()
          return reply.status(502).send({ code: 'CRYPTO_PAYMENT_ERROR', message: `NOWPayments error: ${errBody}` })
        }

        const cryptoData = await nowpaymentsResponse.json() as {
          payment_id: string
          pay_address: string
          pay_amount: number
          expiration_estimate_date: string
        }

        if (!cryptoData.payment_id || !cryptoData.pay_address) {
          return reply.status(502).send({ code: 'CRYPTO_PAYMENT_INVALID', message: 'Invalid response from payment provider' })
        }

        paymentOrderResult = {
          orderId: cryptoData.payment_id,
          provider: 'nowpayments',
          cryptoPaymentUrl: `https://nowpayments.io/payment/${cryptoData.payment_id}`,
          cryptoAddress: cryptoData.pay_address,
          cryptoAmount: cryptoData.pay_amount,
          cryptoCurrency: body.cryptoCurrency,
          expiresAt: cryptoData.expiration_estimate_date,
          disclaimer: '⚠️ Crypto payments are experimental and subject to regulatory compliance',
        }
      } else {
        // Razorpay order
        const order = await razorpay.orders.create({
          amount: Math.round(body.amountInr * 100), // paise
          currency: 'INR',
          receipt: `EC-${body.referenceId.substring(0, 20)}`,
          notes: {
            userId,
            referenceId: body.referenceId,
            referenceType: body.referenceType,
          },
        })

        paymentOrderResult = {
          orderId: order.id,
          provider: 'razorpay',
          razorpayOrder: order,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        }

        // Persist payment record
        await app.sql`
          INSERT INTO payments (
            user_id, amount_inr, method, provider,
            provider_order_id, status,
            ${body.referenceType === 'session' ? app.sql`session_id` : app.sql`booking_id`}
          ) VALUES (
            ${userId}, ${body.amountInr}, ${body.method}, 'razorpay',
            ${order.id}, 'created',
            ${body.referenceId}
          )
        `
      }

      return paymentOrderResult
    }
  )

  // ── POST /payments/webhook/razorpay — Razorpay webhook ──────────────────
  app.post(
    '/webhook/razorpay',
    {
      config: { rawBody: true },
      schema: { tags: ['Payments'] },
    },
    async (request, reply) => {
      const signature = request.headers['x-razorpay-signature'] as string
      const rawBody = (request as unknown as { rawBody: Buffer }).rawBody

      // Verify webhook signature
      const expectedSignature = crypto
        .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
        .update(rawBody)
        .digest('hex')

      if (signature !== expectedSignature) {
        return reply.status(400).send({ code: 'INVALID_SIGNATURE' })
      }

      const event = request.body as {
        event: string
        payload: {
          payment?: { entity: { id: string; order_id: string; status: string; amount: number } }
          order?: { entity: { id: string; receipt: string } }
        }
      }

      if (event.event === 'payment.captured') {
        const payment = event.payload.payment!.entity

        await app.sql`
          UPDATE payments SET
            status = 'captured',
            provider_payment_id = ${payment.id},
            updated_at = NOW()
          WHERE provider_order_id = ${payment.order_id}
        `

        // Find associated session/booking and mark payment_status
        await app.sql`
          UPDATE sessions SET payment_status = 'captured'
          WHERE payment_id IN (
            SELECT id FROM payments WHERE provider_order_id = ${payment.order_id}
          )
        `

        app.log.info({ orderId: payment.order_id }, 'Payment captured')
      }

      if (event.event === 'payment.failed') {
        const payment = event.payload.payment!.entity
        await app.sql`
          UPDATE payments SET
            status = 'failed',
            failure_reason = ${payment.status},
            updated_at = NOW()
          WHERE provider_order_id = ${payment.order_id}
        `
      }

      return reply.status(200).send({ status: 'ok' })
    }
  )

  // ── POST /payments/wallet/topup ──────────────────────────────────────────
  app.post<{ Body: z.infer<typeof walletTopupSchema> }>(
    '/wallet/topup',
    { preHandler: [app.authenticate], schema: { tags: ['Payments'] } },
    async (request, reply) => {
      const userId = request.user.sub
      const { amountInr, paymentMethod } = walletTopupSchema.parse(request.body)

      const cashbackPct = getCashbackPct(amountInr)
      const cashbackInr = Math.floor((amountInr * cashbackPct) / 100)

      const order = await razorpay.orders.create({
        amount: Math.round(amountInr * 100),
        currency: 'INR',
        receipt: `wallet-${userId.substring(0, 10)}-${Date.now()}`,
        notes: { userId, purpose: 'wallet_topup', cashbackInr },
      })

      // Persist payment record
      const [payment] = await app.sql`
        INSERT INTO payments (
          user_id, amount_inr, method, provider, provider_order_id,
          status, cashback_inr
        ) VALUES (
          ${userId}, ${amountInr}, ${paymentMethod}, 'razorpay',
          ${order.id}, 'created', ${cashbackInr}
        )
        RETURNING id
      `

      const [user] = await app.sql`SELECT wallet_balance FROM users WHERE id = ${userId}`

      return {
        orderId: order.id,
        razorpayOrder: order,
        currentBalance: user?.walletBalance ?? 0,
        cashbackPct,
        cashbackInr,
        note: `₹${cashbackInr} cashback will be credited after payment confirmation`,
      }
    }
  )

  // ── GET /payments/wallet/transactions ────────────────────────────────────
  app.get(
    '/wallet/transactions',
    { preHandler: [app.authenticate], schema: { tags: ['Payments'] } },
    async (request) => {
      const userId = request.user.sub

      const txns = await app.sql`
        SELECT
          p.id, p.amount_inr, p.method, p.status,
          p.cashback_inr, p.created_at,
          CASE
            WHEN p.session_id IS NOT NULL THEN 'Charging Session'
            WHEN p.booking_id IS NOT NULL THEN 'Slot Booking'
            ELSE 'Wallet Top-up'
          END AS description
        FROM payments p
        WHERE p.user_id = ${userId}
          AND p.status = 'captured'
        ORDER BY p.created_at DESC
        LIMIT 50
      `

      return txns
    }
  )
}
