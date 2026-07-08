'use client'

import { useState, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ArrowLeft, Calendar, Clock, Zap, ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { ConnectorBadge } from '@/components/charger/ConnectorBadge'
import type { Charger, BookingConfirmation } from '@eazecharge/shared'

const SLOT_DURATION_OPTIONS = [30, 60, 90, 120]

function TimeSlotGrid({
  date,
  chargerId,
  connectorId,
  selectedSlot,
  onSelect,
}: {
  date: string
  chargerId: string
  connectorId: string
  selectedSlot: string | null
  onSelect: (time: string) => void
}) {
  const { data: availability } = useQuery({
    queryKey: ['availability', chargerId, connectorId, date],
    queryFn: () =>
      api.get<{ slots: Array<{ time: string; available: boolean }> }>(
        `/chargers/${chargerId}/availability`,
        { connectorId, date }
      ),
    staleTime: 60_000,
  })

  const slots = availability?.slots ?? []

  if (slots.length === 0) {
    return (
      <div className="text-center text-muted text-sm py-6">
        No slots available for this date
      </div>
    )
  }

  return (
    <div className="grid grid-cols-4 gap-2">
      {slots.map((slot) => (
        <button
          key={slot.time}
          disabled={!slot.available}
          onClick={() => slot.available && onSelect(slot.time)}
          className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
            !slot.available
              ? 'bg-white/5 text-muted/40 cursor-not-allowed line-through'
              : selectedSlot === slot.time
                ? 'bg-primary text-background'
                : 'bg-white/10 text-white hover:bg-white/15'
          }`}
        >
          {slot.time}
        </button>
      ))}
    </div>
  )
}

export default function BookSlotPage() {
  const { chargerId } = useParams<{ chargerId: string }>()
  const router = useRouter()

  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date()
    return d.toISOString().split('T')[0]
  })
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null)
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  const [duration, setDuration] = useState(60)

  const { data: charger } = useQuery({
    queryKey: ['charger', chargerId],
    queryFn: () => api.get<Charger>(`/chargers/${chargerId}`),
  })

  const bookMutation = useMutation({
    mutationFn: () =>
      api.post<BookingConfirmation>('/bookings', {
        chargerId,
        connectorId: selectedConnectorId,
        slotStart: `${selectedDate}T${selectedSlot}:00`,
        slotDurationMin: duration,
      }),
    onSuccess: () => {
      router.push('/bookings')
    },
  })

  // Date navigation
  const dates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() + i)
      return d.toISOString().split('T')[0]
    })
  }, [])

  const selectedConnector = charger?.connectors.find((c) => c.id === selectedConnectorId)
  const canBook = selectedConnectorId && selectedSlot

  if (!charger) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 pt-safe glass border-b border-white/8">
        <button onClick={() => router.back()} className="text-muted hover:text-white p-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold text-sm truncate">Book Slot</h1>
          <div className="text-muted text-xs truncate">{charger.name}</div>
        </div>
      </div>

      <div className="px-4 py-4 space-y-5 max-w-sm mx-auto">
        {/* Connector selector */}
        <div>
          <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Select Connector</p>
          <div className="grid grid-cols-2 gap-2">
            {charger.connectors.filter((c) => c.status !== 'offline').map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedConnectorId(c.id)}
                className={`p-3 rounded-xl border text-left transition-all ${
                  selectedConnectorId === c.id
                    ? 'bg-primary/15 border-primary/40'
                    : 'bg-white/5 border-white/10 hover:border-white/20'
                }`}
              >
                <ConnectorBadge connector={c} showStatus showPower />
                <div className="text-xs text-muted mt-1.5">₹{c.pricePerKwh}/kWh</div>
              </button>
            ))}
          </div>
        </div>

        {/* Duration */}
        <div>
          <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Slot Duration</p>
          <div className="flex gap-2">
            {SLOT_DURATION_OPTIONS.map((d) => (
              <button
                key={d}
                onClick={() => setDuration(d)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  duration === d ? 'bg-primary text-background' : 'bg-white/10 text-muted hover:text-white'
                }`}
              >
                {d}m
              </button>
            ))}
          </div>
        </div>

        {/* Date picker */}
        <div>
          <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Select Date</p>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {dates.map((d) => {
              const date = new Date(d)
              const isToday = d === dates[0]
              return (
                <button
                  key={d}
                  onClick={() => { setSelectedDate(d); setSelectedSlot(null) }}
                  className={`flex-shrink-0 flex flex-col items-center px-3 py-2.5 rounded-xl transition-all ${
                    selectedDate === d
                      ? 'bg-primary text-background'
                      : 'bg-white/10 text-muted hover:text-white'
                  }`}
                >
                  <span className="text-[10px] font-medium">
                    {isToday ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' })}
                  </span>
                  <span className="text-lg font-bold">{date.getDate()}</span>
                  <span className="text-[10px]">
                    {date.toLocaleDateString('en-IN', { month: 'short' })}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Time slot grid */}
        {selectedConnectorId && (
          <div>
            <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Select Time</p>
            <TimeSlotGrid
              date={selectedDate}
              chargerId={chargerId}
              connectorId={selectedConnectorId}
              selectedSlot={selectedSlot}
              onSelect={setSelectedSlot}
            />
          </div>
        )}

        {/* Estimate */}
        {canBook && selectedConnector && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white/5 rounded-2xl p-4 border border-white/8 space-y-2"
          >
            <div className="flex justify-between text-sm">
              <span className="text-muted">Estimated cost</span>
              <span className="font-bold">
                ₹{((selectedConnector.pricePerKwh ?? 12) * selectedConnector.powerKw * (duration / 60)).toFixed(0)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">Energy est.</span>
              <span className="font-bold">~{(selectedConnector.powerKw * (duration / 60)).toFixed(1)} kWh</span>
            </div>
            <div className="flex justify-between text-xs text-muted">
              <span>Confirmation code</span>
              <span>Sent via SMS</span>
            </div>
          </motion.div>
        )}
      </div>

      {/* CTA */}
      <div className="fixed bottom-0 left-0 right-0 px-4 pb-safe py-4 glass border-t border-white/8">
        <button
          disabled={!canBook || bookMutation.isPending}
          onClick={() => bookMutation.mutate()}
          className={`w-full btn-primary flex items-center justify-center gap-2 ${!canBook ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <Zap className="w-4 h-4" />
          {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
        </button>
      </div>
    </div>
  )
}
