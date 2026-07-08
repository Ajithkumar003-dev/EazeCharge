'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { Car, Bike, ChevronRight, Search, CheckCircle2 } from 'lucide-react'
import { api } from '@/lib/api'
import type { VehicleCatalogItem } from '@eazecharge/shared'

type VehicleType = 'car' | 'bike'

export default function VehicleSetupPage() {
  const router = useRouter()
  const [vehicleType, setVehicleType] = useState<VehicleType>('car')
  const [searchQuery, setSearchQuery] = useState('')
  const [catalog, setCatalog] = useState<VehicleCatalogItem[]>([])
  const [selected, setSelected] = useState<VehicleCatalogItem | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const timeout = setTimeout(async () => {
      setLoading(true)
      try {
        const data = await api.get<VehicleCatalogItem[]>(
          `/vehicles/catalog?q=${searchQuery}&vehicle_type=${vehicleType}`
        )
        setCatalog(data)
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }, 300)
    return () => clearTimeout(timeout)
  }, [searchQuery, vehicleType])

  async function saveVehicle() {
    if (!selected) return
    setSaving(true)
    try {
      await api.post('/vehicles', {
        make: selected.make,
        model: selected.model,
        vehicleType: selected.vehicleType,
        batteryKwh: selected.batteryKwh,
        maxRangeKm: selected.maxRangeKm,
        connectorTypes: selected.connectorTypes,
      })
      router.push('/map')
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex-1 max-w-sm mx-auto w-full px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-2xl font-bold mb-1">Your Vehicle</h1>
          <p className="text-muted text-sm mb-6">Select your EV for accurate trip planning</p>

          {/* Vehicle type toggle */}
          <div className="flex gap-2 mb-6">
            {(['car', 'bike'] as const).map((type) => (
              <button
                key={type}
                onClick={() => { setVehicleType(type); setSelected(null) }}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 font-semibold transition-all ${
                  vehicleType === type
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-white/10 text-muted hover:border-white/20'
                }`}
              >
                {type === 'car' ? <Car className="w-4 h-4" /> : <Bike className="w-4 h-4" />}
                {type === 'car' ? 'Car' : 'Bike'}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative mb-4">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              className="input pl-10"
              placeholder={`Search ${vehicleType} model...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
            />
          </div>

          {/* Vehicle list */}
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {loading ? (
              <div className="text-center py-8 text-muted">Loading vehicles...</div>
            ) : catalog.length === 0 ? (
              <div className="text-center py-8 text-muted">No vehicles found</div>
            ) : (
              catalog.map((v, i) => (
                <motion.button
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                  onClick={() => setSelected(v)}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 text-left transition-all ${
                    selected?.make === v.make && selected?.model === v.model
                      ? 'border-primary bg-primary/10'
                      : 'border-white/8 bg-white/3 hover:border-white/20'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm truncate">{v.make} {v.model}</div>
                    <div className="text-muted text-xs">{v.batteryKwh} kWh · {v.maxRangeKm} km range</div>
                  </div>
                  {selected?.make === v.make && selected?.model === v.model && (
                    <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0" />
                  )}
                </motion.button>
              ))
            )}
          </div>
        </motion.div>
      </div>

      {/* Footer CTA */}
      <div className="p-4 max-w-sm mx-auto w-full">
        {selected && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card mb-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">{selected.make} {selected.model}</div>
                <div className="text-muted text-sm">{selected.batteryKwh} kWh · {selected.maxRangeKm} km</div>
              </div>
              <div className="flex gap-1">
                {selected.connectorTypes.map((c) => (
                  <span key={c} className="connector-badge">{c}</span>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        <button
          onClick={selected ? saveVehicle : () => router.push('/map')}
          className="btn-primary w-full flex items-center justify-center gap-2"
          disabled={saving}
        >
          {saving ? 'Saving...' : selected ? (
            <>Let\'s Go! <ChevronRight className="w-4 h-4" /></>
          ) : (
            'Skip for now'
          )}
        </button>
      </div>
    </div>
  )
}
