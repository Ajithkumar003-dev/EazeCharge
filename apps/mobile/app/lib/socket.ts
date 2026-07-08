import { io, type Socket } from 'socket.io-client'
import { getAccessToken } from './api'

const SOCKET_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001'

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
    s.auth = { token: getAccessToken() }
    s.connect()
  }
  return s
}

export function disconnectSocket() {
  socket?.connected && socket.disconnect()
}
