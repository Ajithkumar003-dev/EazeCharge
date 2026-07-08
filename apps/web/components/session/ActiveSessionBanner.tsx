'use client'

import { useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { Zap, ChevronRight } from 'lucide-react'
import { useSessionStore } from '@/store/sessionStore'
import { getSocket } from '@/lib/socket'
import type { LiveSessionMetrics } from '@eazecharge/shared'

export function ActiveSessionBanner() {
  const router = useRouter()
  const { activeSession, liveMetrics, setActiveSession, updateLiveMetrics } = useSessionStore()

  const handleMetrics = useCallback(
    (data: LiveSessionMetrics) => {
      updateLiveMetrics(data)
    },
    [updateLiveMetrics]
  )

  useEffect(() => {
    if (!activeSession) return
    const socket = getSocket()
    socket.emit('subscribe:session', { sessionId: activeSession.id })
    socket.on('session:metrics', handleMetrics)
    return () => {
      socket.off('session:metrics', handleMetrics)
    }
  }, [activeSession, handleMetrics])

  const socCurrent = liveMetrics?.socPercent ?? activeSession?.startSoc ?? 0
  const kwhDelivered = liveMetrics?.kwhDelivered ?? 0
  const costSoFar = liveMetrics?.costSoFar ?? 0

  return (
    <AnimatePresence>
      {activeSession && (
        <motion.button
          initial={{ y: -60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -60, opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          onClick={() => router.push(`/session/${activeSession.id}`)}
          className="absolute top-16 left-4 right-4 z-20 glass border border-charger-available/30 rounded-2xl px-4 py-3 flex items-center gap-3"
          style={{ boxShadow: '0 0 20px rgba(57,255,20,0.15)' }}
        >
          {/* Animated bolt */}
          <div className="w-9 h-9 rounded-full bg-charger-available/20 border border-charger-available/30 flex items-center justify-center flex-shrink-0">
            <motion.div
              animate={{ scale: [1, 1.2, 1], opacity: [0.7, 1, 0.7] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
            >
              <Zap className="w-4 h-4 text-charger-available fill-charger-available" />
            </motion.div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-charger-available animate-pulse" />
              <span className="text-xs font-semibold text-charger-available">Charging Active</span>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-sm font-bold">🔋 {socCurrent.toFixed(0)}%</span>
              <span className="text-xs text-muted">{kwhDelivered.toFixed(2)} kWh</span>
              <span className="text-xs text-muted">₹{costSoFar.toFixed(0)}</span>
            </div>
          </div>

          {/* SOC bar */}
          <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-charger-available"
              style={{ width: `${socCurrent}%` }}
            />
          </div>

          <ChevronRight className="w-4 h-4 text-muted flex-shrink-0" />
        </motion.button>
      )}
    </AnimatePresence>
  )
}
