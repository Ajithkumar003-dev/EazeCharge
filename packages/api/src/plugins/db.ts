import fp from 'fastify-plugin'
import postgres from 'postgres'
import type { FastifyInstance } from 'fastify'

declare module 'fastify' {
  interface FastifyInstance {
    sql: postgres.Sql
  }
}

export const dbPlugin = fp(async (app: FastifyInstance) => {
  const sql = postgres(process.env.DATABASE_URL!, {
    max: 20,
    idle_timeout: 20,
    connect_timeout: 30,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : false,
    onnotice: (notice) => app.log.debug({ notice }, 'PostgreSQL notice'),
    transform: {
      // Snake_case DB columns → camelCase JS keys
      column: postgres.camel,
    },
  })

  // Verify connection
  try {
    await sql`SELECT 1`
    app.log.info('PostgreSQL connected')
  } catch (err) {
    app.log.error({ err }, 'PostgreSQL connection failed')
    throw err
  }

  app.decorate('sql', sql)

  app.addHook('onClose', async () => {
    await sql.end()
    app.log.info('PostgreSQL disconnected')
  })
})
