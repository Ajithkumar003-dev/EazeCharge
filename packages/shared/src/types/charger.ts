export type ConnectorType =
  | 'CCS2'
  | 'CHAdeMO'
  | 'AC_TYPE_2'
  | 'GB_T'
  | 'BHARAT_AC'
  | 'BHARAT_DC'

export type ChargerStatus = 'available' | 'occupied' | 'offline' | 'maintenance' | 'unknown'
export type ConnectorStatus = 'available' | 'occupied' | 'faulted' | 'unknown'
export type VoltScoreColor = 'green' | 'yellow' | 'red'
export type VehicleType = 'car' | 'bike' | 'three_wheeler' | 'universal'

export interface Connector {
  id: string
  type: ConnectorType
  powerKw: number
  status: ConnectorStatus
  pricePerKwh: number
  minChargeInr?: number
}

export interface OperatingHours {
  is24x7: boolean
  mon?: string
  tue?: string
  wed?: string
  thu?: string
  fri?: string
  sat?: string
  sun?: string
}

export interface Charger {
  id: string
  externalId: string | null
  source: string
  name: string
  operator: string
  location: {
    lat: number
    lng: number
  }
  address: string
  city: string
  state: string
  pincode: string
  status: ChargerStatus
  totalConnectors: number
  availableConnectors: number
  connectors: Connector[]
  operatingHours: OperatingHours
  is24x7: boolean
  voltScore: number
  voltScoreColor: VoltScoreColor
  voltScoreUpdatedAt: string | null
  amenities: string[]
  vehicleTypes: VehicleType[]
  isFastCharger: boolean
  hasCanopy: boolean
  photos: string[]
  rating?: number
  totalReviews?: number
  distanceKm?: number
  avgWaitMinutes?: number
  currentlyChargingCount?: number
  lastSyncedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ChargerListItem extends Pick<Charger,
  'id' | 'name' | 'operator' | 'location' | 'address' | 'city' |
  'status' | 'availableConnectors' | 'totalConnectors' | 'connectors' |
  'voltScore' | 'voltScoreColor' | 'isFastCharger' | 'photos' |
  'vehicleTypes' | 'rating' | 'distanceKm'
> {}

export interface ChargerFilters {
  lat?: number
  lng?: number
  radiusKm?: number
  connectorTypes?: ConnectorType[]
  minPowerKw?: number
  maxPricePerKwh?: number
  operator?: string
  status?: ChargerStatus
  vehicleType?: VehicleType
  minVoltScore?: number
  sort?: 'distance' | 'volt_score' | 'rating' | 'price'
  limit?: number
  cursor?: string
}

export interface DeadChargerReport {
  reason: 'not_working' | 'cable_damaged' | 'app_issue' | 'wrong_location' | 'slow_charging' | 'other'
  notes?: string
  photoUrl?: string
}

export interface ChargerListResponse {
  data: ChargerListItem[]
  nextCursor: string | null
  total: number
}
