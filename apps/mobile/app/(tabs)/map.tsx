import { useState, useRef, useCallback, useEffect } from 'react'
import {
  StyleSheet, View, Text, TouchableOpacity, Pressable, ActivityIndicator,
  Dimensions, Platform,
} from 'react-native'
import MapView, { Marker, Circle, PROVIDER_GOOGLE } from 'react-native-maps'
import { Ionicons } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import * as Location from 'expo-location'
import * as Haptics from 'expo-haptics'
import { MotiView } from 'moti'
import { api } from '../lib/api'
import { COLORS } from '@eazecharge/shared'
import type { ChargerListItem, ChargerFilters } from '@eazecharge/shared'

const { width: SCREEN_W } = Dimensions.get('window')

// ─── Charger marker ───────────────────────────────────────────────────────

function ChargerMarker({ charger, selected, onPress }: {
  charger: ChargerListItem
  selected: boolean
  onPress: () => void
}) {
  const color = charger.status === 'available' ? COLORS.voltGreen
    : charger.status === 'occupied' ? '#FF6B35'
    : '#555'

  return (
    <Marker
      coordinate={{ latitude: charger.location.lat, longitude: charger.location.lng }}
      onPress={onPress}
      anchor={{ x: 0.5, y: 1 }}
    >
      <View style={styles.markerWrapper}>
        {charger.status === 'available' && (
          <MotiView
            from={{ scale: 1, opacity: 0.6 }}
            animate={{ scale: 2.2, opacity: 0 }}
            transition={{ type: 'timing', duration: 1500, loop: true }}
            style={[styles.markerPulse, { backgroundColor: color }]}
          />
        )}
        <View style={[
          styles.marker,
          { backgroundColor: color, borderColor: selected ? '#fff' : 'transparent' },
          selected && styles.markerSelected,
        ]}>
          <Ionicons name="flash" size={selected ? 14 : 11} color="#0A0A0F" />
        </View>
      </View>
    </Marker>
  )
}

// ─── Charger bottom card ──────────────────────────────────────────────────

function ChargerCard({ charger, onClose }: { charger: ChargerListItem; onClose: () => void }) {
  const router = useRouter()

  const statusStyle = {
    available: { bg: 'rgba(57,255,20,0.15)', text: COLORS.voltGreen },
    occupied: { bg: 'rgba(255,107,53,0.15)', text: '#FF6B35' },
    offline: { bg: 'rgba(85,85,85,0.15)', text: '#555' },
  }[charger.status] ?? { bg: 'rgba(85,85,85,0.15)', text: '#555' }

  return (
    <MotiView
      from={{ translateY: 200, opacity: 0 }}
      animate={{ translateY: 0, opacity: 1 }}
      transition={{ type: 'spring', damping: 20, stiffness: 300 }}
      style={styles.chargerCard}
    >
      <View style={styles.cardHandle} />

      <View style={styles.cardRow}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
              <Text style={[styles.statusText, { color: statusStyle.text }]}>
                {charger.status.charAt(0).toUpperCase() + charger.status.slice(1)}
              </Text>
            </View>
            {charger.isFastCharger && (
              <View style={styles.fastBadge}>
                <Text style={styles.fastBadgeText}>⚡ Fast</Text>
              </View>
            )}
          </View>
          <Text style={styles.cardTitle} numberOfLines={1}>{charger.name}</Text>
          <Text style={styles.cardSubtitle} numberOfLines={1}>{charger.address}</Text>
        </View>

        <View style={styles.voltScore}>
          <Text style={[styles.voltScoreNum, { color: charger.voltScore >= 85 ? COLORS.voltGreen : charger.voltScore >= 60 ? '#FFD700' : '#FF4444' }]}>
            {charger.voltScore}
          </Text>
          <Text style={styles.voltScoreLabel}>VoltScore</Text>
        </View>
      </View>

      <View style={styles.cardStats}>
        <View style={styles.cardStat}>
          <Ionicons name="flash-outline" size={14} color={COLORS.electricBlue} />
          <Text style={styles.cardStatText}>{charger.maxPowerKw}kW</Text>
        </View>
        <View style={styles.cardStat}>
          <Text style={styles.cardStatText}>₹{charger.minPricePerKwh}/kWh</Text>
        </View>
        {charger.distanceKm && (
          <View style={styles.cardStat}>
            <Ionicons name="location-outline" size={14} color="#888" />
            <Text style={styles.cardStatText}>
              {charger.distanceKm < 1
                ? `${(charger.distanceKm * 1000).toFixed(0)}m`
                : `${charger.distanceKm.toFixed(1)}km`}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.cardActions}>
        <TouchableOpacity
          style={styles.btnGhost}
          onPress={() => router.push(`/charger/${charger.id}`)}
        >
          <Text style={styles.btnGhostText}>Details</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btnPrimary, charger.status === 'offline' && styles.btnDisabled]}
          onPress={() => charger.status !== 'offline' && router.push(`/book/${charger.id}`)}
          disabled={charger.status === 'offline'}
        >
          <Ionicons name="flash" size={16} color="#0A0A0F" />
          <Text style={styles.btnPrimaryText}>
            {charger.status === 'available' ? 'Charge Now' : 'Book Slot'}
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.cardClose} onPress={onClose}>
        <Ionicons name="close" size={18} color="#888" />
      </TouchableOpacity>
    </MotiView>
  )
}

// ─── Main Map Screen ──────────────────────────────────────────────────────

export default function MapScreen() {
  const mapRef = useRef<MapView>(null)
  const [region, setRegion] = useState({
    latitude: 12.9716,
    longitude: 77.5946,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  })
  const [selected, setSelected] = useState<ChargerListItem | null>(null)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [isLocating, setIsLocating] = useState(false)
  const router = useRouter()

  const { data: chargers = [], isLoading, refetch } = useQuery({
    queryKey: ['chargers', region.latitude, region.longitude],
    queryFn: () =>
      api.get<{ chargers: ChargerListItem[] }>('/chargers', {
        lat: region.latitude,
        lng: region.longitude,
        radiusKm: Math.min(25, region.latitudeDelta * 110),
        limit: 50,
      }).then((r) => r.chargers),
    staleTime: 30_000,
  })

  async function locateUser() {
    setIsLocating(true)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') return
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
      const { latitude, longitude } = loc.coords
      setUserLocation({ lat: latitude, lng: longitude })
      mapRef.current?.animateToRegion({
        latitude,
        longitude,
        latitudeDelta: 0.03,
        longitudeDelta: 0.03,
      }, 800)
    } finally {
      setIsLocating(false)
    }
  }

  useEffect(() => {
    locateUser()
  }, [])

  function handleMarkerPress(charger: ChargerListItem) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setSelected(charger)
    mapRef.current?.animateToRegion({
      latitude: charger.location.lat - 0.005,
      longitude: charger.location.lng,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    }, 400)
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFillObject}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={region}
        onRegionChangeComplete={setRegion}
        mapType="mutedStandard"
        showsUserLocation
        showsMyLocationButton={false}
        customMapStyle={DARK_MAP_STYLE}
        onPress={() => setSelected(null)}
      >
        {chargers.map((c) => (
          <ChargerMarker
            key={c.id}
            charger={c}
            selected={selected?.id === c.id}
            onPress={() => handleMarkerPress(c)}
          />
        ))}
      </MapView>

      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.searchBar}
          onPress={() => router.push('/search')}
          activeOpacity={0.8}
        >
          <Ionicons name="search" size={16} color="#888" />
          <Text style={styles.searchPlaceholder}>Search chargers, address…</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.filterBtn} onPress={() => router.push('/filters')}>
          <Ionicons name="options-outline" size={20} color={COLORS.electricBlue} />
        </TouchableOpacity>
      </View>

      {/* Charger count badge */}
      {chargers.length > 0 && (
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{chargers.length} chargers nearby</Text>
        </View>
      )}

      {/* Loading */}
      {isLoading && (
        <View style={styles.loadingBadge}>
          <ActivityIndicator size="small" color={COLORS.electricBlue} />
        </View>
      )}

      {/* Locate button */}
      <TouchableOpacity style={styles.locateBtn} onPress={locateUser} disabled={isLocating}>
        {isLocating ? (
          <ActivityIndicator size="small" color={COLORS.electricBlue} />
        ) : (
          <Ionicons name="locate" size={20} color={COLORS.electricBlue} />
        )}
      </TouchableOpacity>

      {/* AI Planner FAB */}
      <TouchableOpacity
        style={styles.aiFab}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
          router.push('/(tabs)/ai-planner')
        }}
      >
        <MotiView
          from={{ scale: 1 }}
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ type: 'timing', duration: 2000, loop: true }}
        >
          <Ionicons name="flash" size={22} color="#0A0A0F" />
        </MotiView>
        <Text style={styles.aiFabText}>AI Plan</Text>
        <View style={styles.aiDot} />
      </TouchableOpacity>

      {/* Charger detail card */}
      {selected && (
        <ChargerCard charger={selected} onClose={() => setSelected(null)} />
      )}
    </View>
  )
}

// ─── Dark map style ───────────────────────────────────────────────────────

const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0A0A0F' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#666' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0A0A0F' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#1a1a2e' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#16213e' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0d1b2a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
]

// ─── Styles ───────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F' },

  // Marker
  markerWrapper: { alignItems: 'center', justifyContent: 'center', width: 40, height: 40 },
  markerPulse: { position: 'absolute', width: 16, height: 16, borderRadius: 8 },
  marker: {
    width: 28, height: 28, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 4,
    elevation: 5,
  },
  markerSelected: { width: 32, height: 32, borderRadius: 10 },

  // Top bar
  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0,
    paddingTop: Platform.OS === 'ios' ? 52 : 12,
    paddingHorizontal: 16, paddingBottom: 12,
    flexDirection: 'row', gap: 10,
  },
  searchBar: {
    flex: 1, height: 44, backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12,
  },
  searchPlaceholder: { color: '#888', fontSize: 13 },
  filterBtn: {
    width: 44, height: 44, backgroundColor: 'rgba(0,212,255,0.1)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(0,212,255,0.25)',
    alignItems: 'center', justifyContent: 'center',
  },

  // Badges
  countBadge: {
    position: 'absolute', top: Platform.OS === 'ios' ? 108 : 68,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 4,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  countText: { color: '#ccc', fontSize: 11 },
  loadingBadge: {
    position: 'absolute', top: Platform.OS === 'ios' ? 108 : 68,
    right: 16, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 20, padding: 6,
  },

  // FAB buttons
  locateBtn: {
    position: 'absolute', bottom: 200, right: 16,
    width: 44, height: 44,
    backgroundColor: 'rgba(10,10,15,0.9)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8,
    elevation: 6,
  },
  aiFab: {
    position: 'absolute', bottom: 140, right: 16,
    backgroundColor: COLORS.electricBlue,
    borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14,
    flexDirection: 'column', alignItems: 'center', gap: 2,
    shadowColor: COLORS.electricBlue, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5, shadowRadius: 12, elevation: 8,
  },
  aiFabText: { color: '#0A0A0F', fontSize: 9, fontFamily: 'PlusJakartaSans_700Bold' },
  aiDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#39FF14' },

  // Charger card
  chargerCard: {
    position: 'absolute', bottom: 80, left: 16, right: 16,
    backgroundColor: 'rgba(15,15,25,0.95)',
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    padding: 16, paddingTop: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.5, shadowRadius: 20,
    elevation: 12,
  },
  cardHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', alignSelf: 'center', marginBottom: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 },
  cardTitle: { color: '#fff', fontSize: 16, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 2 },
  cardSubtitle: { color: '#888', fontSize: 12 },
  statusBadge: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  statusText: { fontSize: 11, fontFamily: 'PlusJakartaSans_600SemiBold' },
  fastBadge: { backgroundColor: 'rgba(0,212,255,0.15)', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  fastBadgeText: { color: COLORS.electricBlue, fontSize: 11, fontFamily: 'PlusJakartaSans_600SemiBold' },
  voltScore: { alignItems: 'center' },
  voltScoreNum: { fontSize: 24, fontFamily: 'PlusJakartaSans_800ExtraBold' },
  voltScoreLabel: { color: '#888', fontSize: 8, fontFamily: 'PlusJakartaSans_600SemiBold' },
  cardStats: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  cardStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardStatText: { color: '#aaa', fontSize: 12 },
  cardActions: { flexDirection: 'row', gap: 10 },
  btnGhost: {
    flex: 1, height: 44, borderRadius: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  btnGhostText: { color: '#ccc', fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold' },
  btnPrimary: {
    flex: 2, height: 44, borderRadius: 14,
    backgroundColor: COLORS.electricBlue,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  btnPrimaryText: { color: '#0A0A0F', fontSize: 13, fontFamily: 'PlusJakartaSans_700Bold' },
  btnDisabled: { backgroundColor: '#333' },
  cardClose: {
    position: 'absolute', top: 16, right: 16,
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center',
  },
})
