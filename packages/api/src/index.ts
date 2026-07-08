import 'dotenv/config'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import sensible from '@fastify/sensible'
import rateLimit from '@fastify/rate-limit'
import multipart from '@fastify/multipart'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'

import { dbPlugin } from './plugins/db'
import { redisPlugin } from './plugins/redis'
import { socketPlugin } from './plugins/socket'
import { jwtPlugin } from './plugins/jwt'
import { bullMQPlugin } from './plugins/bullmq'

import { authRoutes } from './routes/auth'
import { chargerRoutes } from './routes/chargers'
import { sessionRoutes } from './routes/sessions'
import { bookingRoutes } from './routes/bookings'
import { paymentRoutes } from './routes/payments'
import { vehicleRoutes } from './routes/vehicles'
import { reviewRoutes } from './routes/reviews'
import { tripRoutes } from './routes/trips'
import { userRoutes } from './routes/users'
import { notificationRoutes } from './routes/notifications'

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL ?? 'info',
    transport: process.env.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
  },
})

async function bootstrap() {
  // ── Core Plugins ──────────────────────────────────────────────────────────
  await app.register(cors, {
    origin: [
      process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
      /\.eazecharge\.in$/,
    ],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })

  await app.register(sensible)

  await app.register(rateLimit, {
    max: 200,
    timeWindow: '1 minute',
    redis: undefined, // will be set after redis plugin loads
  })

  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB
      files: 6,
    },
  })

  // ── Swagger Docs ──────────────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    await app.register(swagger, {
      openapi: {
        info: {
          title: 'EazeCharge API',
          description: "India's most intelligent EV Charging Station Aggregator",
          version: '1.0.0',
        },
        servers: [{ url: `http://localhost:${process.env.PORT ?? 3001}` }],
        components: {
          securitySchemes: {
            BearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
            },
          },
        },
      },
    })
    await app.register(swaggerUi, {
      routePrefix: '/docs',
      uiConfig: { docExpansion: 'list', deepLinking: true },
    })
  }

  // ── Infrastructure Plugins ────────────────────────────────────────────────
  await app.register(dbPlugin)
  await app.register(redisPlugin)
  await app.register(jwtPlugin)
  await app.register(bullMQPlugin)
  await app.register(socketPlugin)

  // ── Routes ────────────────────────────────────────────────────────────────
  await app.register(authRoutes,         { prefix: '/v1/auth' })
  await app.register(userRoutes,         { prefix: '/v1/users' })
  await app.register(vehicleRoutes,      { prefix: '/v1/vehicles' })
  await app.register(chargerRoutes,      { prefix: '/v1/chargers' })
  await app.register(sessionRoutes,      { prefix: '/v1/sessions' })
  await app.register(bookingRoutes,      { prefix: '/v1/bookings' })
  await app.register(paymentRoutes,      { prefix: '/v1/payments' })
  await app.register(reviewRoutes,       { prefix: '/v1/reviews' })
  await app.register(tripRoutes,         { prefix: '/v1/trips' })
  await app.register(notificationRoutes, { prefix: '/v1/notifications' })

  // ── Health Check ──────────────────────────────────────────────────────────
  app.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version ?? '1.0.0',
  }))

  // ── Global Error Handler ──────────────────────────────────────────────────
  app.setErrorHandler((error, request, reply) => {
    app.log.error({ err: error, url: request.url, method: request.method })
    if (error.statusCode) {
      return reply.status(error.statusCode).send({ code: error.code, message: error.message })
    }
    return reply.status(500).send({ code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' })
  })

  // ── Start ─────────────────────────────────────────────────────────────────
  const port = parseInt(process.env.PORT ?? '3001', 10)
  await app.listen({ port, host: '0.0.0.0' })
  app.log.info(`EazeCharge API running on port ${port}`)
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})

export { app }
