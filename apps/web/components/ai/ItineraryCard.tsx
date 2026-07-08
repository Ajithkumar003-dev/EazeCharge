'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { MapPin, Zap, UtensilsCrossed, Landmark, Clock, IndianRupee, Leaf, ChevronDown, ChevronUp, Navigation, AlertTriangle } from 'lucide-react'
import type { TripItinerary, ItineraryStop } from '@eazecharge/shared'

interface Props {
  itinerary: TripItinerary
}

function StopCard({ stop, index }: { stop: ItineraryStop; index: number }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.1 }}
      className="bg-white/5 rounded-2xl overflow-hidden border border-white/8"
    >
      {/* Stop header */}
      <div
        className="flex items-start gap-3 p-3 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        {/* Order circle */}
        <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0">
          {index + 1}
        </div>

        <div className="flex-1 min-w-0">
          <div className="font-semibold text-sm truncate">{stop.chargerName}</div>
          <div className="text-muted text-xs truncate">{stop.chargerOperator} • {stop.chargerAddress}</div>

          {/* SOC timeline */}
          <div className="flex items-center gap-2 mt-2">
            <div className="text-xs bg-charger-occupied/20 text-charger-occupied px-2 py-0.5 rounded-full">
              🔋 {stop.socArrive}%
            </div>
            <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: `${stop.socArrive}%` }}
                animate={{ width: `${stop.socDepart}%` }}
                transition={{ duration: 1, delay: index * 0.1 }}
                className="h-full bg-gradient-to-r from-charger-occupied to-charger-available rounded-full"
              />
            </div>
            <div className="text-xs bg-charger-available/20 text-charger-available px-2 py-0.5 rounded-full">
              {stop.socDepart}% 🔋
            </div>
          </div>

          {/* Quick stats */}
          <div className="flex items-center gap-3 mt-2 text-xs text-muted">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {stop.chargeDurationMin} min
            </span>
            <span className="flex items-center gap-1">
              <IndianRupee className="w-3 h-3" />
              {stop.chargeCostInr.toFixed(0)}
            </span>
            {stop.warning && (
              <span className="flex items-center gap-1 text-volt-yellow">
                <AlertTriangle className="w-3 h-3" />
                Low VoltScore
              </span>
            )}
          </div>
        </div>

        <button className="text-muted flex-shrink-0">
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Expanded content */}
      <motion.div
        initial={false}
        animate={{ height: expanded ? 'auto' : 0, opacity: expanded ? 1 : 0 }}
        transition={{ duration: 0.2 }}
        style={{ overflow: 'hidden' }}
      >
        <div className="px-3 pb-3 space-y-3 border-t border-white/8 pt-3">
          {/* Warning */}
          {stop.warning && (
            <div className="flex items-center gap-2 text-xs text-volt-yellow bg-volt-yellow/10 rounded-lg px-2 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
              {stop.warning}
            </div>
          )}

          {/* Restaurants */}
          {stop.restaurants.length > 0 && (
            <div>
              <div className="flex items-center gap-1 text-xs text-muted mb-2">
                <UtensilsCrossed className="w-3 h-3" />
                Eat nearby
              </div>
              <div className="space-y-1.5">
                {stop.restaurants.slice(0, 3).map((r, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="text-yellow-400">⭐</span>
                    <span className="font-medium">{r.name}</span>
                    <span className="text-muted">{r.cuisine} • {r.distanceM < 1000 ? `${r.distanceM}m` : `${(r.distanceM/1000).toFixed(1)}km`}</span>
                    <span className="text-muted ml-auto">{r.rating}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Attractions */}
          {stop.attractions.length > 0 && (
            <div>
              <div className="flex items-center gap-1 text-xs text-muted mb-2">
                <Landmark className="w-3 h-3" />
                Explore nearby
              </div>
              <div className="space-y-1.5">
                {stop.attractions.slice(0, 3).map((a, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span>🏛️</span>
                    <span className="font-medium">{a.name}</span>
                    <span className="text-muted">{a.type} • {a.timeNeededMin}min</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Navigate button */}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${stop.location.lat},${stop.location.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 text-xs text-primary bg-primary/10 rounded-xl py-2 hover:bg-primary/15 transition-colors"
          >
            <Navigation className="w-3 h-3" />
            Navigate to charger
          </a>
        </div>
      </motion.div>
    </motion.div>
  )
}

export function ItineraryCard({ itinerary }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-2xl overflow-hidden w-full max-w-sm"
    >
      {/* Header */}
      <div className="p-4 bg-gradient-to-br from-primary/10 to-transparent border-b border-white/8">
        <div className="flex items-center gap-2 text-xs text-muted mb-2">
          <MapPin className="w-3 h-3" />
          <span>{itinerary.origin.name}</span>
          <span>→</span>
          <span>{itinerary.destination.name}</span>
        </div>

        {/* Summary stats */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { icon: <MapPin className="w-3 h-3" />, value: `${itinerary.totalDistanceKm.toFixed(0)}km`, label: 'Distance' },
            { icon: <Zap className="w-3 h-3" />, value: `${itinerary.stops.length}`, label: 'Stops' },
            { icon: <IndianRupee className="w-3 h-3" />, value: `₹${itinerary.totalChargeCostInr.toFixed(0)}`, label: 'Cost' },
            { icon: <Leaf className="w-3 h-3" />, value: `${itinerary.co2SavedKg.toFixed(1)}kg`, label: 'CO₂ saved' },
          ].map((stat) => (
            <div key={stat.label} className="text-center">
              <div className="flex justify-center text-primary mb-0.5">{stat.icon}</div>
              <div className="font-bold text-sm">{stat.value}</div>
              <div className="text-muted text-[10px]">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Stops */}
      <div className="p-3 space-y-2">
        {itinerary.stops.map((stop, i) => (
          <StopCard key={stop.chargerId} stop={stop} index={i} />
        ))}
      </div>

      {/* Footer */}
      <div className="px-3 pb-3">
        <div className="flex items-center gap-2 text-xs text-muted bg-white/5 rounded-xl p-2">
          <Leaf className="w-3 h-3 text-volt-green" />
          You're saving <span className="text-volt-green font-semibold mx-1">{itinerary.co2SavedKg.toFixed(1)} kg CO₂</span>
          vs an equivalent petrol trip 🌱
        </div>
      </div>
    </motion.div>
  )
}
