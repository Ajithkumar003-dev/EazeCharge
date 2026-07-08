'use client'

import { useEffect, useState, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ArrowLeft, Zap, AlertTriangle, CheckCircle2, MapPin } from 'lucide-react'
import { api } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { useSessionStore } from '@/store/sessionStore'
import type { Session, LiveSessionMetrics, SessionSummary } from '@eazecharge/shared'

// ─── SOC Ring ─────────────────────────────────────────────────────────────

function SOCRing({ soc, size = 200 }: { soc: number; size?: number }) {
  const cx = size / 2
  const r = cx - 14
  const circumference = 2 * Math.PI * r
  const motionSoc = useMotionValue(0)

  useEffect(() => {
    const ctrl = animate(motionSoc, soc, { duration: 0.8, ease: 'easeOut' })
    return ctrl.stop
  }, [soc, motionSoc])

  const dashOffset = useTransform(
    motionSoc,
    [0, 100],
    [circumference, circumference - (circumference * soc) / 100]
  )

  const color = soc >= 60 ? '#39FF14' : soc >= 25 ? '#FFD700' : '#FF4444'

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Track */}
        <circle
          cx={cx} cy={cx} r={r}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={12}
        />
        {/* Progress */}
        <motion.circle
          cx={cx} cy={cx} r={r}
          fill="none"
          stroke={color}
          strokeWidth={12}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cx})`}
          style={{ filter: `drop-shadow(0 0 8px ${color}80)` }}
        />
      </svg>

      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <motion.div
          key={Math.floor(soc)}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-4xl font-black"
          style={{ color }}
        >
          {soc.toFixed(0)}%
        </motion.div>
        <div className="text-xs text-muted font-medium">Battery</div>
      </div>
    </div>
  )
}

// ─── Animated counter ─────────────────────────────────────────────────────

function Counter({ value, prefix = '', suffix = '', decimals = 2 }: {
  value: number; prefix?: string; suffix?: string; decimals?: number
}) {
  const motionVal = useMotionValue(0)
  const [display, setDisplay] = useState('0')

  useEffect(() => {
    const ctrl = animate(motionVal, value, { duration: 0.5, ease: 'easeOut' })
    const unsub = motionVal.on('change', (v) => setDisplay(v.toFixed(decimals)))
    return () => { ctrl.stop(); unsub() }
  }, [value, decimals, motionVal])

  return (
    <span>{prefix}{display}{suffix}</span>
  )
}

// ─── Lightning bolt animation ─────────────────────────────────────────────

function LightningBolt() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {[...Array(3)].map((_, i) => (
        <motion.div
          key={i}
          className="absolute"
          style={{
            left: `${20 + i * 30}%`,
            top: '-10%',
          }}
          animate={{
            y: ['0%', '120%'],
            opacity: [0, 1, 0],
          }}
          transition={{
            repeat: Infinity,
            duration: 1.5 + i * 0.3,
            delay: i * 0.5,
            ease: 'easeIn',
          }}
        >
          <Zap
            className="text-primary"
            style={{
              width: 12 + i * 4,
              height: 12 + i * 4,
              opacity: 0.3,
            }}
          />
        </motion.div>
      ))}
    </div>
  )
}

// ─── Stop Confirmation Modal ───────────────────────────────────────────────

function StopModal({
  onConfirm,
  onCancel,
  isPending,
}: {
  onConfirm: () => void
  onCancel: () => void
  isPending: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-50 flex items-end justify-center bg-black/60"
    >
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="glass rounded-t-3xl w-full p-6 pb-10"
      >
        <div className="flex justify-center mb-4">
          <div className="w-10 h-1 rounded-full bg-white/20" />
        </div>
        <div className="flex flex-col items-center gap-3 mb-6 text-center">
          <div className="w-14 h-14 rounded-full bg-charger-occupied/20 border border-charger-occupied/30 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-charger-occupied" />
          </div>
          <div>
            <h3 className="font-bold text-lg">Stop Charging?</h3>
            <p className="text-muted text-sm mt-1">
              Unplug your vehicle and end this session. Your session data will be saved.
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={onCancel} className="btn-ghost flex-1" disabled={isPending}>
            Keep Charging
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex-1 py-3 rounded-xl font-semibold text-sm bg-charger-occupied/20 text-charger-occupied border border-charger-occupied/30 hover:bg-charger-occupied/30 transition-all disabled:opacity-50"
          >
            {isPending ? 'Stopping...' : 'Stop Session'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Main Page ─────────────────────────────────────────────────────────────

export default function ActiveSessionPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { liveMetrics, updateLiveMetrics, setSessionSummary, clearSession } = useSessionStore()
  const [showStopModal, setShowStopModal] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const timerRef = useRef<NodeJS.Timeout | null>(null)

  const { data: session } = useQuery({
    queryKey: ['session', id],
    queryFn: () => api.get<Session>(`/sessions/${id}`),
    staleTime: 10_000,
    refetchInterval: 30_000,
  })

  // Live metrics via Socket.io
  useEffect(() => {
    const socket = getSocket()
    socket.emit('subscribe:session', { sessionId: id })
    socket.on('session:metrics', (data: LiveSessionMetrics) => {
      updateLiveMetrics(data)
    })
    return () => {
      socket.off('session:metrics')
    }
  }, [id, updateLiveMetrics])

  // Elapsed timer
  useEffect(() => {
    if (!session?.startTime) return
    const start = new Date(session.startTime).getTime()
    timerRef.current = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - start) / 1000))
    }, 1000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [session?.startTime])

  const stopMutation = useMutation({
    mutationFn: () => api.post<SessionSummary>(`/sessions/${id}/stop`),
    onSuccess: (summary) => {
      setSessionSummary(summary)
      clearSession()
      router.replace(`/session/${id}/summary`)
    },
  })

  const soc = liveMetrics?.socPercent ?? session?.startSoc ?? 0
  const kwhDelivered = liveMetrics?.kwhDelivered ?? 0
  const costSoFar = liveMetrics?.costSoFar ?? 0
  const powerKw = liveMetrics?.powerKw ?? 0

  const hours = Math.floor(elapsedSeconds / 3600)
  const mins = Math.floor((elapsedSeconds % 3600) / 60)
  const secs = elapsedSeconds % 60
  const elapsed = `${hours > 0 ? `${hours}h ` : ''}${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`

  const estimatedMinLeft =
    powerKw > 0 && session?.targetSoc
      ? Math.max(0, Math.round(((session.targetSoc - soc) / 100) * (session.batteryCapacityKwh ?? 40) / powerKw * 60))
      : null

  return (
    <div className="h-screen bg-background flex flex-col relative overflow-hidden">
      <LightningBolt />

      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 pt-safe glass border-b border-white/8 relative z-10">
        <button
          onClick={() => router.back()}
          className="text-muted hover:text-white p-1"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <div className="font-semibold text-sm">{session?.chargerName ?? 'Charging Session'}</div>
          <div className="flex items-center gap-1 text-muted text-xs">
            <MapPin className="w-3 h-3" />
            <span className="truncate">{session?.chargerAddress ?? '...'}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-charger-available animate-pulse" />
          <span className="text-xs font-semibold text-charger-available">Live</span>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6 relative z-10">
        {/* SOC Ring */}
        <motion.div
          animate={{ scale: [1, 1.01, 1] }}
          transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
        >
          <SOCRing soc={soc} size={210} />
        </motion.div>

        {/* Elapsed */}
        <div className="text-center">
          <div className="text-3xl font-mono font-bold tabular-nums">
            {elapsed}
          </div>
          <div className="text-muted text-xs mt-0.5">Time elapsed</div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-sm">
          {[
            {
              label: 'Energy',
              value: <Counter value={kwhDelivered} suffix=" kWh" decimals={2} />,
              icon: '⚡',
            },
            {
              label: 'Cost',
              value: <><span className="text-xs">₹</span><Counter value={costSoFar} decimals={0} /></>,
              icon: '💰',
            },
            {
              label: 'Power',
              value: <Counter value={powerKw} suffix=" kW" decimals={1} />,
              icon: '🔌',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white/5 rounded-2xl p-3 text-center border border-white/8"
            >
              <div className="text-xl mb-1">{stat.icon}</div>
              <div className="font-bold text-base tabular-nums">{stat.value}</div>
              <div className="text-muted text-[10px] mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* ETA */}
        {estimatedMinLeft !== null && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-2 text-sm text-muted bg-white/5 rounded-full px-4 py-2"
          >
            <span className="text-primary">⏱</span>
            <span>
              {estimatedMinLeft > 0
                ? `~${estimatedMinLeft} min to ${session?.targetSoc ?? 80}%`
                : 'Charging target reached'}
            </span>
          </motion.div>
        )}

        {/* Connector info */}
        {session && (
          <div className="text-xs text-muted text-center">
            {session.connectorType} • {session.connectorPowerKw} kW  •  ₹{session.pricePerKwh}/kWh
          </div>
        )}
      </div>

      {/* CTA */}
      <div className="px-4 pb-safe py-4 relative z-10">
        <button
          onClick={() => setShowStopModal(true)}
          className="w-full py-4 rounded-2xl font-semibold text-sm bg-charger-occupied/15 text-charger-occupied border border-charger-occupied/30 hover:bg-charger-occupied/25 transition-all active:scale-95"
        >
          Stop Charging
        </button>
      </div>

      {/* Stop modal */}
      <AnimatePresence>
        {showStopModal && (
          <StopModal
            onConfirm={() => stopMutation.mutate()}
            onCancel={() => setShowStopModal(false)}
            isPending={stopMutation.isPending}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
