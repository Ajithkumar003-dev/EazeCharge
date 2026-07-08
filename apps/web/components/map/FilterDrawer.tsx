'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Zap, Filter, RotateCcw } from 'lucide-react'
import { useMapStore } from '@/store/mapStore'
import { CONNECTOR_LABELS } from '@eazecharge/shared'
import type { ConnectorType } from '@eazecharge/shared'

const CONNECTOR_TYPES: ConnectorType[] = [
  'CCS2', 'CHAdeMO', 'AC_TYPE_2', 'GB_T', 'BHARAT_AC', 'BHARAT_DC',
]

const POWER_OPTIONS = [
  { label: 'Any', value: 0 },
  { label: '7+ kW', value: 7 },
  { label: '22+ kW', value: 22 },
  { label: '50+ kW', value: 50 },
  { label: '150+ kW', value: 150 },
]

const RADIUS_OPTIONS = [
  { label: '2 km', value: 2 },
  { label: '5 km', value: 5 },
  { label: '10 km', value: 10 },
  { label: '25 km', value: 25 },
]

const AMENITIES = ['wifi', 'restroom', 'food', 'parking', 'shopping']

export function FilterDrawer() {
  const { filters, setFilters, resetFilters, isFilterDrawerOpen, setFilterDrawerOpen } = useMapStore()

  function toggleConnector(type: ConnectorType) {
    const current = filters.connectorTypes ?? []
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type]
    setFilters({ connectorTypes: next })
  }

  function toggleAmenity(amenity: string) {
    const current = filters.amenities ?? []
    const next = current.includes(amenity)
      ? current.filter((a) => a !== amenity)
      : [...current, amenity]
    setFilters({ amenities: next })
  }

  const activeFilterCount = [
    (filters.connectorTypes?.length ?? 0) > 0,
    (filters.minPowerKw ?? 0) > 0,
    filters.availableOnly,
    filters.fastChargerOnly,
    (filters.amenities?.length ?? 0) > 0,
    (filters.radiusKm ?? 10) !== 10,
  ].filter(Boolean).length

  return (
    <AnimatePresence>
      {isFilterDrawerOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 z-20"
            onClick={() => setFilterDrawerOpen(false)}
          />

          {/* Drawer */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="absolute bottom-0 left-0 right-0 z-30 glass rounded-t-3xl max-h-[80vh] flex flex-col"
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-primary" />
                <span className="font-semibold">Filter Chargers</span>
                {activeFilterCount > 0 && (
                  <span className="bg-primary text-background text-xs font-bold px-1.5 py-0.5 rounded-full">
                    {activeFilterCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={resetFilters}
                  className="text-muted hover:text-white flex items-center gap-1 text-xs"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
                <button onClick={() => setFilterDrawerOpen(false)} className="text-muted hover:text-white p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-5">
              {/* Radius */}
              <div>
                <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Search Radius</p>
                <div className="flex gap-2">
                  {RADIUS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setFilters({ radiusKm: opt.value })}
                      className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all ${
                        filters.radiusKm === opt.value
                          ? 'bg-primary text-background'
                          : 'bg-white/10 text-muted hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick toggles */}
              <div>
                <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Quick Filters</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setFilters({ availableOnly: !filters.availableOnly })}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all ${
                      filters.availableOnly
                        ? 'bg-charger-available/20 text-charger-available border border-charger-available/30'
                        : 'bg-white/10 text-muted hover:text-white'
                    }`}
                  >
                    Available Now
                  </button>
                  <button
                    onClick={() => setFilters({ fastChargerOnly: !filters.fastChargerOnly })}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1 ${
                      filters.fastChargerOnly
                        ? 'bg-primary/20 text-primary border border-primary/30'
                        : 'bg-white/10 text-muted hover:text-white'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Fast Charge
                  </button>
                </div>
              </div>

              {/* Minimum power */}
              <div>
                <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Min. Charging Speed</p>
                <div className="flex gap-2 flex-wrap">
                  {POWER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setFilters({ minPowerKw: opt.value })}
                      className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                        filters.minPowerKw === opt.value
                          ? 'bg-primary text-background'
                          : 'bg-white/10 text-muted hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Connector types */}
              <div>
                <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Connector Type</p>
                <div className="flex flex-wrap gap-2">
                  {CONNECTOR_TYPES.map((type) => {
                    const selected = filters.connectorTypes?.includes(type)
                    return (
                      <button
                        key={type}
                        onClick={() => toggleConnector(type)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                          selected
                            ? 'bg-primary/20 text-primary border-primary/40'
                            : 'bg-white/5 text-muted border-white/10 hover:border-white/20'
                        }`}
                      >
                        {CONNECTOR_LABELS[type] ?? type}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Amenities */}
              <div>
                <p className="text-xs text-muted font-semibold uppercase tracking-wider mb-2">Amenities</p>
                <div className="flex flex-wrap gap-2">
                  {AMENITIES.map((a) => {
                    const selected = filters.amenities?.includes(a)
                    const emoji: Record<string, string> = {
                      wifi: '📶', restroom: '🚻', food: '🍔', parking: '🅿️', shopping: '🛍️',
                    }
                    return (
                      <button
                        key={a}
                        onClick={() => toggleAmenity(a)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all capitalize ${
                          selected
                            ? 'bg-volt-green/20 text-volt-green border-volt-green/30'
                            : 'bg-white/5 text-muted border-white/10 hover:border-white/20'
                        }`}
                      >
                        {emoji[a]} {a}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Apply CTA */}
            <div className="px-4 py-4 border-t border-white/8">
              <button
                onClick={() => setFilterDrawerOpen(false)}
                className="btn-primary w-full"
              >
                Apply Filters
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
