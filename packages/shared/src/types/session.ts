export type SessionStatus =
  | 'initiated'
  | 'charging'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet' | 'rfid' | 'crypto' | 'corporate'
export type PaymentStatus = 'pending' | 'captured' | 'failed' | 'refunded'

export interface Session {
  id: string
  userId: string
  chargerId: string
  chargerName?: string
  vehicleId: string | null
  connectorId: string
  bookingId: string | null
  ocppTransactionId: number | null
  status: SessionStatus
  energyKwh: number
  energyCostInr: number
  pricePerKwh: number
  startedAt: string | null
  endedAt: string | null
  durationMinutes: number | null
  co2SavedKg: number | null
  paymentId: string | null
  paymentMethod: PaymentMethod | null
  paymentStatus: PaymentStatus
  socStart: number | null
  socEnd: number | null
  createdAt: string
  updatedAt: string
}

export interface LiveSessionMetrics {
  sessionId: string
  status: SessionStatus
  energyKwh: number
  costSoFarInr: number
  durationMinutes: number
  powerKw: number
  socCurrent: number | null
  estimatedTimeRemainingMin: number | null
}

export interface SessionSummary {
  sessionId: string
  chargerName: string
  chargerAddress: string
  energyKwh: number
  totalCostInr: number
  durationMinutes: number
  co2SavedKg: number
  paymentStatus: PaymentStatus
  vehicleNickname: string | null
  startedAt: string
  endedAt: string
}

export interface StartSessionRequest {
  chargerId: string
  connectorId: string
  bookingId?: string
  vehicleId?: string
  paymentMethod: PaymentMethod
  socStart?: number
}
