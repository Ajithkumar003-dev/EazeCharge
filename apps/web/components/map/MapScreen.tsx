'use client'

import { useRef, useEffect, useState, useCallback } from 'react'
import mapboxgl from 'mapbox-gl'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageCircle, Navigation, SlidersHorizontal, Search, Zap } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'

import { useMapStore } from '@/store/mapStore'
import { useSessionStore } from '@/store/sessionStore'
import { useSocketStore } from '@/lib/socket'
import { api } from '@/lib/api'
import { ChargerDetailPanel } from '../charger/ChargerDetailPanel'
import { FilterDrawer } from './FilterDrawer'
import { ActiveSessionBanner } from '../session/ActiveSessionBanner'
import type { ChargerListItem } from '@eazecharge/shared'
import { COLORS } from '@eazecharge/shared'

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? ''

// India center
const DEFAULT_CENTER: [number, number] = [78.9629, 20.5937]
const DEFAULT_ZOOM = 5

function chargerColor(status: string, voltScoreColor: string): string {
  if (status === 'offline' || status === 'maintenance') return COLORS.offline
  if (voltScoreColor === 'red' || status === 'occupied') return COLORS.occupied
  return COLORS.available
}

export default function MapScreen() {
  const mapContainer = useRef<HTMLDivElement>(null)
  const map = useRef<mapboxgl.Map | null>(null)
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map())
  const router = useRouter()

  const { selectedChargerId, setSelectedChargerId, filters, viewport, setViewport } = useMapStore()
  const { activeSession } = useSessionStore()
  const [showFilters, setShowFilters] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null)
  const [mapReady, setMapReady] = useState(false)

  // Fetch chargers near current viewport
  const { data: chargers, refetch } = useQuery({
    queryKey: ['chargers', viewport, filters],
    queryFn: () =>
      api.get<{ data: ChargerListItem[] }>('/chargers', {
        params: {
          lat: viewport.lat,
          lng: viewport.lng,
          radius_km: Math.max(10, 40000 / Math.pow(2, viewport.zoom)), // zoom-adaptive radius
          ...filters,
        },
      }),
    enabled: mapReady,
    staleTime: 30_000,
  })

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || map.current) return

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      attributionControl: false,
      logoPosition: 'bottom-right',
    })

    const m = map.current

    m.on('load', () => {
      // Customize map style for dark EV theme
      m.setPaintProperty('background', 'background-color', '#0A0A0F')

      // Get user location
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude]
          setUserLocation(coords)
          m.flyTo({ center: coords, zoom: 12, duration: 1500 })
          setViewport({ lat: pos.coords.latitude, lng: pos.coords.longitude, zoom: 12 })
        },
        () => {
          // Fallback to Bengaluru
          m.flyTo({ center: [77.5946, 12.9716], zoom: 11, duration: 1500 })
          setViewport({ lat: 12.9716, lng: 77.5946, zoom: 11 })
        }
      )

      setMapReady(true)
    })

    m.on('moveend', () => {
      const center = m.getCenter()
      setViewport({ lat: center.lat, lng: center.lng, zoom: m.getZoom() })
    })

    return () => {
      m.remove()
      map.current = null
    }
  }, []) // eslint-disable-line

  // Render charger markers
  useEffect(() => {
    if (!map.current || !chargers?.data) return

    const m = map.current
    const newIds = new Set(chargers.data.map((c) => c.id))

    // Remove old markers
    markersRef.current.forEach((marker, id) => {
      if (!newIds.has(id)) {
        marker.remove()
        markersRef.current.delete(id)
      }
    })

    // Add/update markers
    chargers.data.forEach((charger) => {
      if (markersRef.current.has(charger.id)) return

      const color = chargerColor(charger.status, charger.voltScoreColor)
      const isAvailable = charger.status === 'available'

      const el = document.createElement('div')
      el.className = 'charger-marker-container'
      el.style.cssText = 'position:relative;cursor:pointer;width:32px;height:32px;'

      el.innerHTML = `
        ${isAvailable ? `<div style="
          position:absolute;inset:-4px;border-radius:50%;background:${color}33;
          animation:pulse-ring 2s ease-out infinite;pointer-events:none;
        "></div>` : ''}
        <div style="
          width:32px;height:32px;border-radius:50%;
          background:${color};
          border:2px solid ${color}99;
          display:flex;align-items:center;justify-content:center;
          box-shadow:0 0 12px ${color}66;
          ${isAvailable ? 'animation:charger-pulse 2s ease-in-out infinite;' : ''}
          transition:transform 0.2s;
          font-size:14px;
        ">⚡</div>
      `

      el.addEventListener('click', () => {
        setSelectedChargerId(charger.id)
        m.flyTo({
          center: [charger.location.lng, charger.location.lat],
          zoom: Math.max(m.getZoom(), 14),
          offset: [0, 100], // account for bottom drawer
        })
      })

      const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat([charger.location.lng, charger.location.lat])
        .addTo(m)

      markersRef.current.set(charger.id, marker)
    })
  }, [chargers, setSelectedChargerId])

  // User location marker
  useEffect(() => {
    if (!map.current || !userLocation) return

    const el = document.createElement('div')
    el.style.cssText = `
      width:16px;height:16px;border-radius:50%;
      background:#00D4FF;border:3px solid white;
      box-shadow:0 0 0 6px rgba(0,212,255,0.2);
    `

    new mapboxgl.Marker({ element: el }).setLngLat(userLocation).addTo(map.current)
  }, [userLocation])

  // Socket.io real-time updates
  useEffect(() => {
    const socket = useSocketStore.getState().socket
    if (!socket) return

    const handler = (data: { chargerId: string; status: string }) => {
      refetch()
    }

    socket.on('charger:status_update', handler)
    return () => { socket.off('charger:status_update', handler) }
  }, [refetch])

  const handleMyLocation = useCallback(() => {
    if (!map.current) return
    navigator.geolocation.getCurrentPosition((pos) => {
      map.current!.flyTo({
        center: [pos.coords.longitude, pos.coords.latitude],
        zoom: 13,
        duration: 1000,
      })
    })
  }, [])

  return (
    <div className="relative w-full h-screen overflow-hidden bg-background">
      {/* Map container */}
      <div ref={mapContainer} className="absolute inset-0" />

      {/* ── Top Bar ────────────────────────────────────────── */}
      <div className="absolute top-0 left-0 right-0 z-20 p-4 pt-safe">
        <div className="flex gap-2 max-w-lg mx-auto">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
            <input
              className="input pl-10 h-11 glass border-white/10"
              placeholder="Search chargers, cities..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button
            onClick={() => setShowFilters(true)}
            className={`glass border border-white/10 rounded-xl w-11 h-11 flex items-center justify-center transition-colors ${
              Object.keys(filters).length > 0 ? 'border-primary text-primary' : 'text-muted hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Filter chips */}
        {Object.keys(filters).length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex gap-2 mt-2 overflow-x-auto pb-1 max-w-lg mx-auto"
          >
            {filters.status && (
              <span className="glass text-xs px-3 py-1 rounded-full border border-white/10 whitespace-nowrap capitalize text-primary">
                {filters.status}
              </span>
            )}
            {filters.connector_types && (
              <span className="glass text-xs px-3 py-1 rounded-full border border-white/10 whitespace-nowrap text-primary">
                {filters.connector_types}
              </span>
            )}
          </motion.div>
        )}
      </div>

      {/* ── Active Session Banner ──────────────────────────── */}
      {activeSession && (
        <div className="absolute top-20 left-0 right-0 z-20 px-4 max-w-lg mx-auto">
          <ActiveSessionBanner session={activeSession} />
        </div>
      )}

      {/* ── Map Controls ──────────────────────────────────── */}
      <div className="absolute right-4 bottom-48 z-20 flex flex-col gap-2">
        <button
          onClick={handleMyLocation}
          className="glass border border-white/10 rounded-xl w-10 h-10 flex items-center justify-center text-primary hover:border-primary/50 transition-colors"
        >
          <Navigation className="w-4 h-4" />
        </button>
      </div>

      {/* ── AI Floating Button ─────────────────────────────── */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => router.push('/ai-planner')}
        className="absolute bottom-40 right-4 z-20 w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-glow-blue"
      >
        <MessageCircle className="w-6 h-6 text-background" />
        <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-volt-green flex items-center justify-center text-background text-[8px] font-bold">
          AI
        </div>
      </motion.button>

      {/* ── Charger Count Badge ────────────────────────────── */}
      {chargers && (
        <div className="absolute bottom-40 left-4 z-20">
          <div className="glass border border-white/10 rounded-full px-3 py-1.5 text-xs text-muted">
            <Zap className="inline w-3 h-3 text-primary mr-1" />
            {chargers.data.length} chargers nearby
          </div>
        </div>
      )}

      {/* ── Bottom Drawer ──────────────────────────────────── */}
      <AnimatePresence>
        {selectedChargerId && (
          <ChargerDetailPanel
            chargerId={selectedChargerId}
            onClose={() => setSelectedChargerId(null)}
          />
        )}
      </AnimatePresence>

      {/* ── Filter Drawer ──────────────────────────────────── */}
      <AnimatePresence>
        {showFilters && <FilterDrawer onClose={() => setShowFilters(false)} />}
      </AnimatePresence>
    </div>
  )
}
