import { Worker } from 'bullmq'
import axios from 'axios'
import type { FastifyInstance } from 'fastify'

const OCM_API = 'https://api.openchargemap.io/v3'

export function chargerSyncWorker(
  app: FastifyInstance,
  connection: { url: string }
): Worker {
  return new Worker(
    'charger-sync',
    async (job) => {
      app.log.info('Starting charger sync from all networks...')

      await Promise.allSettled([
        syncOpenChargeMap(app),
        syncTataPower(app),
        syncAther(app),
      ])

      app.log.info('Charger sync complete')
    },
    { connection, concurrency: 1 }
  )
}

async function syncOpenChargeMap(app: FastifyInstance) {
  try {
    const response = await axios.get(`${OCM_API}/poi`, {
      params: {
        key: process.env.OPEN_CHARGE_MAP_API_KEY,
        countrycode: 'IN',
        maxresults: 2000,
        compact: true,
        verbose: false,
        levelid: '2,3', // Level 2 + DC Fast
      },
      timeout: 30000,
    })

    const stations = response.data as Array<{
      ID: number
      AddressInfo: { Title: string; AddressLine1: string; Town: string; StateOrProvince: string; Postcode: string; Latitude: number; Longitude: number }
      OperatorInfo?: { Title: string }
      Connections?: Array<{ ConnectionTypeID: number; PowerKW: number; StatusTypeID: number }>
    }>

    for (const station of stations) {
      const { AddressInfo: addr, OperatorInfo, Connections } = station

      const connectors = (Connections ?? []).map((c, i) => ({
        id: String(i + 1),
        type: mapOCMConnectionType(c.ConnectionTypeID),
        powerKw: c.PowerKW ?? 0,
        status: c.StatusTypeID === 50 ? 'available' : 'unknown',
        pricePerKwh: 18, // default ₹18/kWh
      }))

      await app.sql`
        INSERT INTO chargers (
          external_id, source, name, operator,
          location, address, city, state, pincode,
          connectors, is_fast_charger, vehicle_types
        ) VALUES (
          ${'ocm-' + station.ID},
          'ocm',
          ${addr.Title},
          ${OperatorInfo?.Title ?? 'Independent'},
          ST_SetSRID(ST_MakePoint(${addr.Longitude}, ${addr.Latitude}), 4326),
          ${addr.AddressLine1 ?? ''},
          ${addr.Town ?? ''},
          ${addr.StateOrProvince ?? ''},
          ${addr.Postcode ?? ''},
          ${JSON.stringify(connectors)},
          ${connectors.some((c) => c.powerKw >= 50)},
          ${['car']}
        )
        ON CONFLICT (external_id) DO UPDATE SET
          name = EXCLUDED.name,
          connectors = EXCLUDED.connectors,
          last_synced_at = NOW(),
          updated_at = NOW()
      `
    }

    app.log.info({ count: stations.length }, 'OCM sync complete')
  } catch (err) {
    app.log.error({ err }, 'OCM sync failed')
  }
}

async function syncTataPower(app: FastifyInstance) {
  // Tata Power EZ Charge API integration (API key required in production)
  // Stubbed — replace with real Tata Power API endpoint
  app.log.debug('Tata Power sync: requires partnership API key')
}

async function syncAther(app: FastifyInstance) {
  // Ather Grid API integration — partner API required
  app.log.debug('Ather Grid sync: requires partnership API key')
}

function mapOCMConnectionType(typeId: number): string {
  const typeMap: Record<number, string> = {
    33: 'CCS2',
    2: 'CHAdeMO',
    25: 'AC_TYPE_2',
    28: 'GB_T',
    30: 'BHARAT_AC',
    29: 'BHARAT_DC',
  }
  return typeMap[typeId] ?? 'AC_TYPE_2'
}
