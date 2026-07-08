export interface GeoPoint {
  name: string
  lat: number
  lng: number
  placeId?: string
}

export interface Restaurant {
  name: string
  cuisine: string
  rating: number
  distanceM: number
  priceLevel?: number
  openNow?: boolean
  photoUrl?: string
  mapsUrl?: string
}

export interface Attraction {
  name: string
  type: string
  rating?: number
  distanceM: number
  timeNeededMin?: number
  photoUrl?: string
  mapsUrl?: string
}

export interface ItineraryStop {
  order: number
  chargerId: string
  chargerName: string
  chargerOperator: string
  chargerAddress: string
  location: GeoPoint
  segmentDistanceKm: number
  socArrive: number
  socDepart: number
  chargeDurationMin: number
  chargeCostInr: number
  estimatedArrivalTime?: string
  restaurants: Restaurant[]
  attractions: Attraction[]
  voltScore?: number
  voltScoreColor?: string
  warning?: string
}

export interface TripMapData {
  routePolyline: string
  stops: Array<{ lat: number; lng: number; order: number }>
  origin: GeoPoint
  destination: GeoPoint
}

export interface TripItinerary {
  id?: string
  origin: GeoPoint
  destination: GeoPoint
  totalDistanceKm: number
  totalDurationMin: number
  stops: ItineraryStop[]
  totalChargeCostInr: number
  totalChargeTimeMin: number
  co2SavedKg: number
  mapData: TripMapData
  vehicleModel: string
  batteryPctAtStart: number
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  metadata?: {
    toolUse?: string
    itinerary?: TripItinerary
    mapData?: TripMapData
  }
}

export interface TripPlanRequest {
  message: string
  conversationId?: string
  vehicleId?: string
  voiceAudioUrl?: string
  stream?: boolean
}

export type TripSSEEventType =
  | 'text_delta'
  | 'tool_use'
  | 'chargers_preview'
  | 'itinerary'
  | 'map_data'
  | 'error'
  | 'done'

export interface TripSSEEvent {
  type: TripSSEEventType
  content?: string
  message?: string
  itinerary?: TripItinerary
  mapData?: TripMapData
  error?: string
}
