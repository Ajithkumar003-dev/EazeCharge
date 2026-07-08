import { create } from 'zustand'
import type { Session, LiveSessionMetrics, SessionSummary } from '@eazecharge/shared'

interface SessionStore {
  activeSession: Session | null
  liveMetrics: LiveSessionMetrics | null
  sessionSummary: SessionSummary | null

  setActiveSession: (session: Session | null) => void
  updateLiveMetrics: (metrics: LiveSessionMetrics) => void
  setSessionSummary: (summary: SessionSummary | null) => void
  clearSession: () => void
}

export const useSessionStore = create<SessionStore>((set) => ({
  activeSession: null,
  liveMetrics: null,
  sessionSummary: null,

  setActiveSession: (session) => set({ activeSession: session }),

  updateLiveMetrics: (metrics) => set({ liveMetrics: metrics }),

  setSessionSummary: (summary) => set({ sessionSummary: summary }),

  clearSession: () =>
    set({ activeSession: null, liveMetrics: null, sessionSummary: null }),
}))
