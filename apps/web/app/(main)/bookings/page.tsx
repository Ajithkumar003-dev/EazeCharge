'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Calendar, Clock, MapPin, Zap, X, QrCode } from 'lucide-react'
import { api } from '@/lib/api'
import type { Booking } from '@eazecharge/shared'

const TAB_LABELS = ['Upcoming', 'Past'] as const
type Tab = (typeof TAB_LABELS)[number]

function statusBadge(status: string) {
  const map: Record<string, string> = {
    confirmed: 'bg-charger-available/20 text-charger-available',
    pending: 'bg-volt-yellow/20 text-volt-yellow',
    cancelled: 'bg-charger-offline/20 text-charger-offline',
    completed: 'bg-primary/20 text-primary',
    no_show: 'bg-charger-occupied/20 text-charger-occupied',
  }
  return map[status] ?? 'bg-white/10 text-muted'
}

function BookingCard({ booking, onCancel }: { booking: Booking; onCancel: (id: string) => void }) {
  const router = useRouter()
  const isUpcoming = ['confirmed', 'pending'].includes(booking.status)
  const slotDate = new Date(booking.slotStart)

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl overflow-hidden border border-white/8"
    >
      {/* Top bar */}
      <div className="flex items-center gap-2 px-4 py-2 bg-white/5 border-b border-white/8">
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusBadge(booking.status)}`}>
          {booking.status.replace('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
        </span>
        <span className="text-muted text-xs ml-auto">#{booking.confirmationCode}</span>
      </div>

      <div className="p-4">
        {/* Charger info */}
        <div className="flex items-start gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <Zap className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm truncate">{booking.chargerName}</div>
            <div className="flex items-center gap-1 text-muted text-xs mt-0.5">
              <MapPin className="w-3 h-3" />
              <span className="truncate">{booking.chargerAddress}</span>
            </div>
          </div>
        </div>

        {/* Date/time */}
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div className="flex items-center gap-2 bg-white/5 rounded-xl p-2.5">
            <Calendar className="w-3.5 h-3.5 text-primary" />
            <div>
              <div className="text-xs font-semibold">
                {slotDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </div>
              <div className="text-muted text-[10px]">Date</div>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-white/5 rounded-xl p-2.5">
            <Clock className="w-3.5 h-3.5 text-primary" />
            <div>
              <div className="text-xs font-semibold">
                {slotDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className="text-muted text-[10px]">{booking.slotDurationMin} min slot</div>
            </div>
          </div>
        </div>

        {/* Connector */}
        <div className="text-xs text-muted mb-3">
          Connector: <span className="text-white font-medium">{booking.connectorType}</span>
          {' · '}
          Est. cost: <span className="text-white font-medium">₹{booking.estimatedCostInr?.toFixed(0) ?? '—'}</span>
        </div>

        {/* Queue notice */}
        {booking.queuePosition && booking.queuePosition > 1 && (
          <div className="flex items-center gap-2 text-xs text-volt-yellow bg-volt-yellow/10 rounded-lg px-3 py-2 mb-3">
            ⏳ You're #{booking.queuePosition} in queue
          </div>
        )}

        {/* Actions */}
        {isUpcoming && (
          <div className="flex gap-2">
            <button
              onClick={() => router.push(`/charger/${booking.chargerId}`)}
              className="flex-1 btn-ghost text-xs py-2 flex items-center justify-center gap-1"
            >
              <QrCode className="w-3.5 h-3.5" />
              View QR
            </button>
            <button
              onClick={() => onCancel(booking.id)}
              className="flex-1 text-xs py-2 rounded-xl border border-charger-occupied/30 text-charger-occupied bg-charger-occupied/10 hover:bg-charger-occupied/20 transition-colors flex items-center justify-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        )}
      </div>
    </motion.div>
  )
}

export default function BookingsPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<Tab>('Upcoming')

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ['bookings'],
    queryFn: () => api.get<Booking[]>('/bookings'),
    staleTime: 30_000,
  })

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/bookings/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bookings'] }),
  })

  const upcoming = bookings.filter((b) => ['confirmed', 'pending'].includes(b.status))
  const past = bookings.filter((b) => ['completed', 'cancelled', 'no_show'].includes(b.status))
  const displayed = activeTab === 'Upcoming' ? upcoming : past

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 pt-safe glass border-b border-white/8">
        <button onClick={() => router.back()} className="text-muted hover:text-white p-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-semibold">My Bookings</h1>
        <div className="ml-auto bg-primary/15 text-primary text-xs font-bold px-2 py-0.5 rounded-full">
          {upcoming.length} upcoming
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 py-3">
        {TAB_LABELS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all ${
              activeTab === tab
                ? 'bg-primary/15 text-primary'
                : 'text-muted hover:text-white'
            }`}
          >
            {tab}
            {tab === 'Upcoming' && upcoming.length > 0 && (
              <span className="ml-1.5 bg-primary text-background text-xs font-bold px-1.5 py-0.5 rounded-full">
                {upcoming.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="px-4 pb-8 space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : displayed.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16 text-muted"
          >
            <div className="text-4xl mb-3">
              {activeTab === 'Upcoming' ? '📅' : '📋'}
            </div>
            <div className="font-semibold mb-1">
              {activeTab === 'Upcoming' ? 'No upcoming bookings' : 'No past bookings'}
            </div>
            <div className="text-sm">
              {activeTab === 'Upcoming'
                ? 'Book a charging slot from the map!'
                : 'Your charging history will appear here.'}
            </div>
            {activeTab === 'Upcoming' && (
              <button onClick={() => router.push('/map')} className="btn-primary mt-4 mx-auto">
                Find Chargers
              </button>
            )}
          </motion.div>
        ) : (
          <AnimatePresence mode="popLayout">
            {displayed.map((b) => (
              <BookingCard
                key={b.id}
                booking={b}
                onCancel={(id) => cancelMutation.mutate(id)}
              />
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}
