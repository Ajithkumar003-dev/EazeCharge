export type NotificationType =
  | 'session_start'
  | 'session_end'
  | 'slot_reminder'
  | 'low_volt_warning'
  | 'charger_available'
  | 'booking_confirmed'
  | 'payment_success'
  | 'payment_failed'
  | 'emergency'
  | 'wallet_credit'
  | 'queue_update'

export type NotificationChannel = 'push' | 'sms' | 'email' | 'in_app'

export interface Notification {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  data: Record<string, unknown>
  channel: NotificationChannel
  isRead: boolean
  sentAt: string | null
  readAt: string | null
  createdAt: string
}
