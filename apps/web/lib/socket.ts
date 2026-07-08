import { io, type Socket } from 'socket.io-client'
import { create } from 'zustand'
import { getAccessToken } from './api'
import type { WS_EVENTS } from '@eazecharge/shared'

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

let socket: Socket | null = null

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      auth: { token: getAccessToken() },
      transports: ['websocket'],
    })
  }
  return socket
}

export function connectSocket() {
  const s = getSocket()
  if (!s.connected) {
    // Update auth token before connecting
    s.auth = { token: getAccessToken() }
    s.connect()
  }
  return s
}

export function disconnectSocket() {
  if (socket?.connected) {
    socket.disconnect()
  }
}

export function subscribeToCharger(chargerId: string) {
  getSocket().emit('subscribe:charger', { chargerId })
}

export function unsubscribeFromCharger(chargerId: string) {
  getSocket().emit('unsubscribe:charger', { chargerId })
}

export function subscribeToSession(sessionId: string) {
  getSocket().emit('subscribe:session', { sessionId })
}

// ─── Zustand socket store ──────────────────────────────────────────────────

interface SocketStore {
  connected: boolean
  setConnected: (v: boolean) => void
}

export const useSocketStore = create<SocketStore>((set) => ({
  connected: false,
  setConnected: (connected) => set({ connected }),
}))

// Wire socket lifecycle to store
if (typeof window !== 'undefined') {
  getSocket().on('connect', () => {
    useSocketStore.getState().setConnected(true)
  })
  getSocket().on('disconnect', () => {
    useSocketStore.getState().setConnected(false)
  })
}
