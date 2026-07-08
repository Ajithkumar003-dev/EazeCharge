import { create } from 'zustand'
import type { ChargerFilters, ChargerListItem } from '@eazecharge/shared'

interface Viewport {
  latitude: number
  longitude: number
  zoom: number
}

interface MapStore {
  viewport: Viewport
  selectedChargerId: string | null
  chargers: ChargerListItem[]
  filters: ChargerFilters
  isFilterDrawerOpen: boolean
  isLocating: boolean

  setViewport: (v: Partial<Viewport>) => void
  setSelectedChargerId: (id: string | null) => void
  setChargers: (chargers: ChargerListItem[]) => void
  updateChargerStatus: (chargerId: string, patch: Partial<ChargerListItem>) => void
  setFilters: (f: Partial<ChargerFilters>) => void
  resetFilters: () => void
  setFilterDrawerOpen: (open: boolean) => void
  setLocating: (v: boolean) => void
}

const DEFAULT_FILTERS: ChargerFilters = {
  connectorTypes: [],
  minPowerKw: 0,
  maxPricePerKwh: 0,
  availableOnly: false,
  fastChargerOnly: false,
  amenities: [],
  operators: [],
  radiusKm: 10,
}

export const useMapStore = create<MapStore>((set) => ({
  viewport: {
    latitude: 12.9716,   // Bengaluru default
    longitude: 77.5946,
    zoom: 12,
  },
  selectedChargerId: null,
  chargers: [],
  filters: DEFAULT_FILTERS,
  isFilterDrawerOpen: false,
  isLocating: false,

  setViewport: (v) =>
    set((state) => ({ viewport: { ...state.viewport, ...v } })),

  setSelectedChargerId: (id) => set({ selectedChargerId: id }),

  setChargers: (chargers) => set({ chargers }),

  updateChargerStatus: (chargerId, patch) =>
    set((state) => ({
      chargers: state.chargers.map((c) =>
        c.id === chargerId ? { ...c, ...patch } : c
      ),
    })),

  setFilters: (f) =>
    set((state) => ({ filters: { ...state.filters, ...f } })),

  resetFilters: () => set({ filters: DEFAULT_FILTERS }),

  setFilterDrawerOpen: (open) => set({ isFilterDrawerOpen: open }),

  setLocating: (isLocating) => set({ isLocating }),
}))
