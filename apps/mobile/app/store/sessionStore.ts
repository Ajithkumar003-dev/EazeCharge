import { create } from 'zustand'
import type { Session, LiveSessionMetrics, SessionSummary } from '@eazecharge/shared'

interface SessionStore {
  activeSession: Session | null
  liveMetrics: LiveSessionMetrics | null
  sessionSummary: SessionSummary | null

  setActiveSession: (s: Session | null) => void
  updateLiveMetrics: (m: LiveSessionMetrics) => void
  setSessionSummary: (s: SessionSummary | null) => void
  clearSession: () => void
}

export const useSessionStore = create<SessionStore>((set) => ({
  activeSession: null,
  liveMetrics: null,
  sessionSummary: null,

  setActiveSession: (activeSession) => set({ activeSession }),
  updateLiveMetrics: (liveMetrics) => set({ liveMetrics }),
  setSessionSummary: (sessionSummary) => set({ sessionSummary }),
  clearSession: () => set({ activeSession: null, liveMetrics: null, sessionSummary: null }),
}))
