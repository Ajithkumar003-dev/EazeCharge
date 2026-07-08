export type UserRole = 'rider' | 'fleet_manager' | 'operator' | 'admin'

export interface User {
  id: string
  phone: string | null
  email: string | null
  name: string
  avatarUrl: string | null
  preferredLang: string
  role: UserRole
  walletBalance: number
  rfidCardId: string | null
  isVerified: boolean
  dpdpConsent: boolean
  dpdpConsentAt: string | null
  lastLoginAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

export interface AuthResponse extends AuthTokens {
  user: User & { isNewUser: boolean }
}

export interface OTPSendRequest {
  phone: string
}

export interface OTPSendResponse {
  requestId: string
  expiresIn: number
}

export interface OTPVerifyRequest {
  phone: string
  otp: string
  requestId: string
  dpdpConsent?: boolean
}

export interface UserStats {
  totalSessions: number
  totalKwh: number
  totalCo2SavedKg: number
  totalSpentInr: number
  memberSince: string
}
