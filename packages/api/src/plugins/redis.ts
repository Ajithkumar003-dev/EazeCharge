import fp from 'fastify-plugin'
import { createClient } from 'redis'
import type { FastifyInstance } from 'fastify'
import type { RedisClientType } from 'redis'

declare module 'fastify' {
  interface FastifyInstance {
    redis: RedisClientType
  }
}

export const redisPlugin = fp(async (app: FastifyInstance) => {
  const client = createClient({
    url: process.env.REDIS_URL!,
    socket: {
      reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
    },
  }) as RedisClientType

  client.on('error', (err) => app.log.error({ err }, 'Redis error'))
  client.on('connect', () => app.log.info('Redis connected'))
  client.on('reconnecting', () => app.log.warn('Redis reconnecting'))

  await client.connect()

  app.decorate('redis', client)

  app.addHook('onClose', async () => {
    await client.quit()
    app.log.info('Redis disconnected')
  })
})
