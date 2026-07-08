'use client'

import dynamic from 'next/dynamic'
import { Suspense } from 'react'

// Dynamic import to avoid SSR issues with Mapbox
const MapScreen = dynamic(() => import('@/components/map/MapScreen'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-screen bg-background flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-12 h-12 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto" />
        <p className="text-muted text-sm">Loading map...</p>
      </div>
    </div>
  ),
})

export default function MapPage() {
  return (
    <Suspense>
      <MapScreen />
    </Suspense>
  )
}
