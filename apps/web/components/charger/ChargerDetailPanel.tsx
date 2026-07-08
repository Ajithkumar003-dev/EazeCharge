'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import {
  X, MapPin, Star, Clock, Zap, Navigation, BookOpen, Camera,
  UtensilsCrossed, ChevronRight, AlertTriangle
} from 'lucide-react'
import { api } from '@/lib/api'
import { VoltScoreGauge } from './VoltScoreGauge'
import { ConnectorBadge } from './ConnectorBadge'
import type { Charger } from '@eazecharge/shared'

interface Props {
  chargerId: string
  onClose: () => void
}

const TABS = ['Overview', 'Reviews', 'Nearby', 'Directions'] as const
type Tab = (typeof TABS)[number]

export function ChargerDetailPanel({ chargerId, onClose }: Props) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>('Overview')

  const { data: charger, isLoading } = useQuery({
    queryKey: ['charger', chargerId],
    queryFn: () => api.get<Charger>(`/chargers/${chargerId}`),
    staleTime: 30_000,
  })

  function openNavigation() {
    if (!charger) return
    const { lat, lng } = charger.location
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`
    window.open(url, '_blank')
  }

  function bookSlot() {
    router.push(`/book/${chargerId}`)
  }

  const voltColor = charger?.voltScoreColor ?? 'yellow'
  const statusColor = {
    available: 'bg-charger-available/20 text-charger-available',
    occupied: 'bg-charger-occupied/20 text-charger-occupied',
    offline: 'bg-charger-offline/20 text-charger-offline',
    maintenance: 'bg-yellow-500/20 text-yellow-400',
    unknown: 'bg-white/10 text-muted',
  }[charger?.status ?? 'unknown']

  return (
    <motion.div
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      className="absolute bottom-0 left-0 right-0 z-30 glass rounded-t-3xl max-h-[75vh] flex flex-col"
      style={{ boxShadow: '0 -4px 40px rgba(0,0,0,0.5)' }}
    >
      {/* Drag handle */}
      <div className="flex justify-center pt-3 pb-1">
        <div className="w-10 h-1 rounded-full bg-white/20" />
      </div>

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : !charger ? null : (
        <>
          {/* Header */}
          <div className="px-4 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusColor}`}>
                    {charger.status.charAt(0).toUpperCase() + charger.status.slice(1)}
                  </span>
                  {charger.isFastCharger && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                      Fast Charge
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold leading-tight">{charger.name}</h2>
                <div className="flex items-center gap-1 text-muted text-sm mt-0.5">
                  <MapPin className="w-3 h-3" />
                  <span className="truncate">{charger.address}, {charger.city}</span>
                </div>
                {charger.distanceKm && (
                  <p className="text-muted text-xs mt-0.5">
                    {charger.distanceKm < 1
                      ? `${(charger.distanceKm * 1000).toFixed(0)}m away`
                      : `${charger.distanceKm.toFixed(1)} km away`}
                  </p>
                )}
              </div>
              <button onClick={onClose} className="text-muted hover:text-white p-1 flex-shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* VoltScore + Connectors row */}
            <div className="flex items-center gap-3 mt-3">
              <VoltScoreGauge score={charger.voltScore} color={voltColor} size="sm" />
              <div className="flex flex-wrap gap-1">
                {charger.connectors.map((c) => (
                  <ConnectorBadge key={c.id} connector={c} />
                ))}
              </div>
            </div>

            {/* Low VoltScore warning */}
            {charger.voltScore < 60 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-2 flex items-center gap-2 text-xs text-volt-yellow bg-volt-yellow/10 rounded-xl px-3 py-2 border border-volt-yellow/20"
              >
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Low VoltScore — charger may be unreliable. Check reviews before navigating.</span>
              </motion.div>
            )}
          </div>

          {/* Tabs */}
          <div className="flex gap-1 px-4 mb-1">
            {TABS.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`text-sm font-medium px-3 py-1.5 rounded-lg transition-all ${
                  activeTab === tab
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto px-4 pb-28">
            {activeTab === 'Overview' && (
              <div className="space-y-3">
                {/* Connector slots grid */}
                <div className="grid grid-cols-2 gap-2">
                  {charger.connectors.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-xl border flex flex-col gap-1 ${
                        c.status === 'available'
                          ? 'bg-charger-available/10 border-charger-available/30'
                          : c.status === 'occupied'
                            ? 'bg-charger-occupied/10 border-charger-occupied/30'
                            : 'bg-white/5 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="connector-badge">{c.type}</span>
                        <span className={`text-xs font-semibold ${
                          c.status === 'available' ? 'text-charger-available' :
                          c.status === 'occupied' ? 'text-charger-occupied' : 'text-muted'
                        }`}>
                          {c.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">{c.powerKw} kW</span>
                        <span className="text-muted">₹{c.pricePerKwh}/kWh</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Stats row */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-white/5 rounded-xl p-3 text-center">
                    <Zap className="w-4 h-4 text-primary mx-auto mb-1" />
                    <div className="font-bold text-sm">{charger.availableConnectors}/{charger.totalConnectors}</div>
                    <div className="text-muted text-xs">Available</div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3 text-center">
                    <Star className="w-4 h-4 text-yellow-400 mx-auto mb-1" />
                    <div className="font-bold text-sm">{charger.rating?.toFixed(1) ?? 'N/A'}</div>
                    <div className="text-muted text-xs">{charger.totalReviews} reviews</div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3 text-center">
                    <Clock className="w-4 h-4 text-muted mx-auto mb-1" />
                    <div className="font-bold text-sm">{charger.is24x7 ? '24/7' : 'Limited'}</div>
                    <div className="text-muted text-xs">Hours</div>
                  </div>
                </div>

                {/* Amenities */}
                {charger.amenities.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {charger.amenities.map((a) => (
                      <span key={a} className="text-xs bg-white/5 px-3 py-1 rounded-full text-muted capitalize">
                        {a}
                      </span>
                    ))}
                  </div>
                )}

                {/* Currently charging */}
                {(charger.currentlyChargingCount ?? 0) > 0 && (
                  <div className="flex items-center gap-2 text-sm text-muted">
                    <div className="w-2 h-2 rounded-full bg-charger-available animate-pulse" />
                    {charger.currentlyChargingCount} EV{(charger.currentlyChargingCount ?? 0) > 1 ? 's' : ''} charging right now
                  </div>
                )}
              </div>
            )}

            {activeTab === 'Reviews' && (
              <div className="space-y-3">
                {(charger as Charger & { recentReviews?: Array<{
                  id: string; rating: number; body: string; tips: string; userName: string; createdAt: string
                }> }).recentReviews?.map((r) => (
                  <div key={r.id} className="bg-white/5 rounded-xl p-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium text-sm">{r.userName}</span>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }, (_, i) => (
                          <Star key={i} className={`w-3 h-3 ${i < r.rating ? 'text-yellow-400 fill-yellow-400' : 'text-white/20'}`} />
                        ))}
                      </div>
                    </div>
                    {r.body && <p className="text-muted text-sm">{r.body}</p>}
                    {r.tips && (
                      <div className="mt-2 bg-primary/10 rounded-lg px-2 py-1 text-xs text-primary">
                        💡 Tip: {r.tips}
                      </div>
                    )}
                  </div>
                ))}
                <button className="w-full text-center text-muted text-sm py-2 hover:text-white" onClick={() => router.push(`/charger/${chargerId}/reviews`)}>
                  View all reviews →
                </button>
              </div>
            )}

            {activeTab === 'Nearby' && (
              <div className="py-4 text-center text-muted text-sm">
                Navigate to this charger and check the AI trip planner for nearby food & attractions.
                <button
                  onClick={() => router.push('/ai-planner')}
                  className="mt-3 text-primary flex items-center gap-1 mx-auto"
                >
                  Open AI Planner <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {activeTab === 'Directions' && (
              <div className="space-y-2 py-2">
                {[
                  { label: 'Google Maps', icon: '🗺️', url: `https://maps.google.com/?q=${charger.location.lat},${charger.location.lng}` },
                  { label: 'OLA Maps', icon: '🚕', url: `https://maps.olacabs.com/?lat=${charger.location.lat}&lng=${charger.location.lng}` },
                  { label: 'Apple Maps', icon: '🍎', url: `https://maps.apple.com/?daddr=${charger.location.lat},${charger.location.lng}` },
                ].map((nav) => (
                  <a
                    key={nav.label}
                    href={nav.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 p-3 bg-white/5 rounded-xl hover:bg-white/8 transition-colors"
                  >
                    <span className="text-xl">{nav.icon}</span>
                    <span className="font-medium">Open in {nav.label}</span>
                    <ChevronRight className="w-4 h-4 text-muted ml-auto" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* CTA */}
          <div className="absolute bottom-0 left-0 right-0 p-4 pb-safe glass border-t border-white/8">
            <div className="flex gap-2">
              <button onClick={openNavigation} className="btn-ghost flex-1 flex items-center justify-center gap-2">
                <Navigation className="w-4 h-4" />
                Navigate
              </button>
              <button
                onClick={bookSlot}
                disabled={charger.status === 'offline'}
                className="btn-primary flex-1 flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                {charger.status === 'available' ? 'Charge Now' : 'Book Slot'}
              </button>
            </div>
          </div>
        </>
      )}
    </motion.div>
  )
}
