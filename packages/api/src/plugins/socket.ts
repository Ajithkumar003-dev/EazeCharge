import fp from 'fastify-plugin'
import { Server } from 'socket.io'
import type { FastifyInstance } from 'fastify'
import { WS_EVENTS } from '@eazecharge/shared'

declare module 'fastify' {
  interface FastifyInstance {
    io: Server
  }
}

export const socketPlugin = fp(async (app: FastifyInstance) => {
  const io = new Server(app.server, {
    cors: {
      origin: [
        process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
        /\.eazecharge\.in$/,
      ],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 30000,
    pingInterval: 25000,
  })

  // ── Auth middleware ──────────────────────────────────────────────────────
  io.use(async (socket, next) => {
    const token = socket.handshake.auth.token as string | undefined
    if (!token) return next() // allow unauthenticated for public rooms
    try {
      const payload = app.jwt.verify<{ sub: string }>(token)
      socket.data.userId = payload.sub
      next()
    } catch {
      next(new Error('Invalid token'))
    }
  })

  // ── Connection handling ──────────────────────────────────────────────────
  io.on('connection', (socket) => {
    app.log.debug({ socketId: socket.id }, 'Socket connected')

    // Subscribe to charger real-time status room
    socket.on(WS_EVENTS.SUBSCRIBE_CHARGER, ({ charger_id }: { charger_id: string }) => {
      void socket.join(`charger:${charger_id}`)
    })

    socket.on(WS_EVENTS.UNSUBSCRIBE_CHARGER, ({ charger_id }: { charger_id: string }) => {
      void socket.leave(`charger:${charger_id}`)
    })

    // Subscribe to active session live metrics
    socket.on(WS_EVENTS.SUBSCRIBE_SESSION, ({ session_id }: { session_id: string }) => {
      if (socket.data.userId) {
        void socket.join(`session:${session_id}`)
      }
    })

    // Join charger "currently charging" feed
    socket.on(WS_EVENTS.JOIN_CHARGER_FEED, ({ charger_id }: { charger_id: string }) => {
      void socket.join(`feed:${charger_id}`)
    })

    socket.on('disconnect', (reason) => {
      app.log.debug({ socketId: socket.id, reason }, 'Socket disconnected')
    })
  })

  // ── Redis Pub/Sub bridge ──────────────────────────────────────────────────
  // Subscribe to Redis channels and broadcast to Socket.io rooms
  const subscriber = app.redis.duplicate()
  await subscriber.connect()

  await subscriber.pSubscribe('charger:*:status', (message, channel) => {
    const chargerId = channel.split(':')[1]
    if (!chargerId) return
    try {
      const data = JSON.parse(message)
      io.to(`charger:${chargerId}`).emit(WS_EVENTS.CHARGER_STATUS_UPDATE, data)
    } catch { /* ignore parse errors */ }
  })

  await subscriber.pSubscribe('charger:*:volt_score', (message, channel) => {
    const chargerId = channel.split(':')[1]
    if (!chargerId) return
    try {
      const data = JSON.parse(message)
      io.to(`charger:${chargerId}`).emit(WS_EVENTS.CHARGER_VOLT_SCORE_UPDATE, data)
    } catch { /* ignore parse errors */ }
  })

  await subscriber.pSubscribe('session:*:metrics', (message, channel) => {
    const sessionId = channel.split(':')[1]
    if (!sessionId) return
    try {
      const data = JSON.parse(message)
      io.to(`session:${sessionId}`).emit(WS_EVENTS.SESSION_METER_UPDATE, data)
    } catch { /* ignore parse errors */ }
  })

  await subscriber.pSubscribe('session:*:completed', (message, channel) => {
    const sessionId = channel.split(':')[1]
    if (!sessionId) return
    try {
      const data = JSON.parse(message)
      io.to(`session:${sessionId}`).emit(WS_EVENTS.SESSION_COMPLETED, data)
    } catch { /* ignore parse errors */ }
  })

  app.decorate('io', io)

  app.addHook('onClose', async () => {
    await subscriber.quit()
    io.close()
  })
})
