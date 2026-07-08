import type { ConnectorType, VehicleType } from './charger'

export interface Vehicle {
  id: string
  userId: string
  nickname: string | null
  make: string
  model: string
  year: number | null
  vehicleType: VehicleType
  batteryKwh: number | null
  maxRangeKm: number | null
  connectorTypes: ConnectorType[]
  color: string | null
  registration: string | null
  isPrimary: boolean
  obd2DeviceId: string | null
  createdAt: string
  updatedAt: string
}

export interface VehicleCatalogItem {
  make: string
  model: string
  yearRange: string
  vehicleType: VehicleType
  batteryKwh: number
  maxRangeKm: number
  connectorTypes: ConnectorType[]
  imageUrl?: string
}

export interface CreateVehicleRequest {
  nickname?: string
  make: string
  model: string
  year?: number
  vehicleType: VehicleType
  batteryKwh?: number
  maxRangeKm?: number
  connectorTypes?: ConnectorType[]
  color?: string
  registration?: string
}
