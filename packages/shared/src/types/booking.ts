export type BookingStatus = 'confirmed' | 'cancelled' | 'no_show' | 'completed' | 'expired'

export interface Booking {
  id: string
  userId: string
  chargerId: string
  chargerName?: string
  chargerAddress?: string
  vehicleId: string | null
  connectorId: string
  slotStart: string
  slotEnd: string
  status: BookingStatus
  queuePosition: number | null
  queueNotified: boolean
  calendarEventId: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateBookingRequest {
  chargerId: string
  connectorId: string
  slotStart: string
  vehicleId?: string
  addToCalendar?: boolean
}

export interface BookingConfirmation {
  bookingId: string
  slotStart: string
  slotEnd: string
  queuePosition: number | null
  confirmationCode: string
}
