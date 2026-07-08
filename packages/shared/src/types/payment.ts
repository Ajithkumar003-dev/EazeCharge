import type { PaymentMethod, PaymentStatus } from './session'

export type CryptoCurrency = 'BTC' | 'ETH' | 'USDT'

export interface Payment {
  id: string
  userId: string
  sessionId: string | null
  bookingId: string | null
  amountInr: number
  currency: string
  method: PaymentMethod
  provider: string | null
  providerOrderId: string | null
  providerPaymentId: string | null
  cryptoCurrency: CryptoCurrency | null
  cryptoAmount: number | null
  cryptoAddress: string | null
  status: PaymentStatus
  cashbackInr: number
  cashbackCreditedAt: string | null
  gstAmount: number | null
  invoiceNumber: string | null
  failureReason: string | null
  createdAt: string
  updatedAt: string
}

export interface CreatePaymentOrderRequest {
  amountInr: number
  method: PaymentMethod
  referenceId: string
  referenceType: 'session' | 'booking' | 'wallet_topup'
  cryptoCurrency?: CryptoCurrency
}

export interface PaymentOrder {
  orderId: string
  provider: string
  razorpayOrder?: RazorpayOrder
  cryptoPaymentUrl?: string
  cryptoAmount?: number
  expiresAt: string
}

export interface RazorpayOrder {
  id: string
  entity: string
  amount: number
  currency: string
  receipt: string
  status: string
}

export interface WalletTransaction {
  id: string
  type: 'credit' | 'debit'
  amountInr: number
  description: string
  balanceAfter: number
  createdAt: string
}
