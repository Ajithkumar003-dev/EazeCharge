import { useEffect, useState, useRef } from 'react'
import {
  StyleSheet, View, Text, TouchableOpacity, Alert, Platform, Vibration,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useQuery, useMutation } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import Svg, { Circle as SvgCircle } from 'react-native-svg'
import Animated, {
  useSharedValue, useAnimatedProps, withTiming, withRepeat, withSequence,
  useAnimatedStyle, Easing,
} from 'react-native-reanimated'
import { MotiView } from 'moti'
import { api } from '../lib/api'
import { getSocket } from '../lib/socket'
import { useSessionStore } from '../store/sessionStore'
import { COLORS } from '@eazecharge/shared'
import type { LiveSessionMetrics, SessionSummary } from '@eazecharge/shared'

const AnimatedCircle = Animated.createAnimatedComponent(SvgCircle)

// ─── SOC Arc ──────────────────────────────────────────────────────────────

function SOCGauge({ soc }: { soc: number }) {
  const size = 220
  const cx = size / 2
  const r = cx - 18
  const circumference = 2 * Math.PI * r

  const progress = useSharedValue(0)
  useEffect(() => {
    progress.value = withTiming(soc / 100, { duration: 800, easing: Easing.out(Easing.cubic) })
  }, [soc])

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }))

  const color = soc >= 60 ? '#39FF14' : soc >= 25 ? '#FFD700' : '#FF4444'

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <SvgCircle
          cx={cx} cy={cx} r={r}
          fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={14}
        />
        <AnimatedCircle
          cx={cx} cy={cx} r={r}
          fill="none" stroke={color} strokeWidth={14}
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cx})`}
        />
      </Svg>

      <View style={styles.socCenter}>
        <Text style={[styles.socValue, { color }]}>{soc.toFixed(0)}%</Text>
        <Text style={styles.socLabel}>Battery</Text>
      </View>
    </View>
  )
}

// ─── Lightning particles ──────────────────────────────────────────────────

function LightningParticles() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {[0, 1, 2].map((i) => (
        <MotiView
          key={i}
          from={{ translateY: 0, opacity: 0 }}
          animate={{ translateY: 600, opacity: [0, 0.4, 0] }}
          transition={{
            type: 'timing', duration: 1800 + i * 300, delay: i * 600,
            loop: true,
          }}
          style={[styles.particle, { left: `${20 + i * 30}%` as any }]}
        >
          <Ionicons name="flash" size={10 + i * 4} color={COLORS.electricBlue} />
        </MotiView>
      ))}
    </View>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const { liveMetrics, updateLiveMetrics, clearSession, setSessionSummary } = useSessionStore()
  const [elapsed, setElapsed] = useState(0)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const { data: session } = useQuery({
    queryKey: ['session', id],
    queryFn: () => api.get<any>(`/sessions/${id}`),
    staleTime: 15_000,
  })

  // Socket
  useEffect(() => {
    const socket = getSocket()
    socket.emit('subscribe:session', { sessionId: id })
    socket.on('session:metrics', (m: LiveSessionMetrics) => {
      updateLiveMetrics(m)
    })
    return () => { socket.off('session:metrics') }
  }, [id])

  // Timer
  useEffect(() => {
    if (!session?.startTime) return
    const start = new Date(session.startTime).getTime()
    timerRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [session?.startTime])

  const stopMutation = useMutation({
    mutationFn: () => api.post<SessionSummary>(`/sessions/${id}/stop`),
    onSuccess: (summary) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setSessionSummary(summary)
      clearSession()
      router.replace(`/session/${id}/summary`)
    },
  })

  function confirmStop() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
    Alert.alert(
      'Stop Charging?',
      'Unplug your vehicle and end this session.',
      [
        { text: 'Keep Charging', style: 'cancel' },
        {
          text: 'Stop Session',
          style: 'destructive',
          onPress: () => stopMutation.mutate(),
        },
      ]
    )
  }

  const soc = liveMetrics?.socPercent ?? session?.startSoc ?? 0
  const kwh = liveMetrics?.kwhDelivered ?? 0
  const cost = liveMetrics?.costSoFar ?? 0
  const power = liveMetrics?.powerKw ?? 0

  const h = Math.floor(elapsed / 3600)
  const m = Math.floor((elapsed % 3600) / 60)
  const s = elapsed % 60
  const elapsedStr = `${h > 0 ? `${h}h ` : ''}${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`

  return (
    <View style={styles.container}>
      <LightningParticles />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-down" size={24} color="#888" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{session?.chargerName ?? 'Charging Session'}</Text>
          <View style={styles.liveRow}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Live Session</Text>
          </View>
        </View>
      </View>

      {/* SOC ring */}
      <View style={styles.socWrapper}>
        <SOCGauge soc={soc} />
      </View>

      {/* Elapsed */}
      <View style={styles.elapsed}>
        <Text style={styles.elapsedValue}>{elapsedStr}</Text>
        <Text style={styles.elapsedLabel}>Time elapsed</Text>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        {[
          { emoji: '⚡', value: `${kwh.toFixed(2)}`, unit: 'kWh' },
          { emoji: '💰', value: `₹${cost.toFixed(0)}`, unit: 'Cost' },
          { emoji: '🔌', value: `${power.toFixed(1)}`, unit: 'kW' },
        ].map((s) => (
          <View key={s.unit} style={styles.statCard}>
            <Text style={styles.statEmoji}>{s.emoji}</Text>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statUnit}>{s.unit}</Text>
          </View>
        ))}
      </View>

      {/* ETA */}
      {power > 0 && session?.targetSoc && (
        <View style={styles.eta}>
          <Ionicons name="time-outline" size={14} color={COLORS.electricBlue} />
          <Text style={styles.etaText}>
            ~{Math.max(0, Math.round(((session.targetSoc - soc) / 100) * (session.batteryCapacityKwh ?? 40) / power * 60))} min to {session.targetSoc}%
          </Text>
        </View>
      )}

      {/* Stop button */}
      <TouchableOpacity
        style={styles.stopBtn}
        onPress={confirmStop}
        disabled={stopMutation.isPending}
        activeOpacity={0.85}
      >
        <Text style={styles.stopBtnText}>
          {stopMutation.isPending ? 'Stopping...' : 'Stop Charging'}
        </Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F', alignItems: 'center' },
  particle: { position: 'absolute', top: 0 },

  header: {
    width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 52 : 20, paddingBottom: 12,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#fff', fontSize: 15, fontFamily: 'PlusJakartaSans_700Bold' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#39FF14' },
  liveText: { color: '#39FF14', fontSize: 11, fontFamily: 'PlusJakartaSans_600SemiBold' },

  socWrapper: { marginTop: 16, marginBottom: 8 },
  socCenter: { alignItems: 'center' },
  socValue: { fontSize: 44, fontFamily: 'PlusJakartaSans_800ExtraBold', lineHeight: 48 },
  socLabel: { color: '#888', fontSize: 12, marginTop: 2 },

  elapsed: { alignItems: 'center', marginBottom: 24 },
  elapsedValue: { color: '#fff', fontSize: 28, fontFamily: 'PlusJakartaSans_700Bold', letterSpacing: 1 },
  elapsedLabel: { color: '#888', fontSize: 11, marginTop: 2 },

  statsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 24, marginBottom: 16, width: '100%' },
  statCard: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    padding: 14, alignItems: 'center', gap: 4,
  },
  statEmoji: { fontSize: 22 },
  statValue: { color: '#fff', fontSize: 17, fontFamily: 'PlusJakartaSans_700Bold' },
  statUnit: { color: '#888', fontSize: 10 },

  eta: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(0,212,255,0.08)', borderRadius: 20,
    paddingHorizontal: 16, paddingVertical: 8, marginBottom: 24,
  },
  etaText: { color: '#aaa', fontSize: 13 },

  stopBtn: {
    position: 'absolute', bottom: Platform.OS === 'ios' ? 44 : 24,
    left: 24, right: 24,
    backgroundColor: 'rgba(255,107,53,0.15)',
    borderWidth: 1, borderColor: 'rgba(255,107,53,0.35)',
    borderRadius: 18, paddingVertical: 16, alignItems: 'center',
  },
  stopBtnText: { color: '#FF6B35', fontSize: 15, fontFamily: 'PlusJakartaSans_700Bold' },
})
