import { create } from 'zustand'
import type { User, AuthTokens } from '@eazecharge/shared'
import { setAccessToken, setRefreshToken, clearTokens } from '../lib/api'

interface AuthStore {
  user: User | null
  tokens: AuthTokens | null
  isAuthenticated: boolean

  setUser: (user: User) => void
  setTokens: (tokens: AuthTokens) => void
  updateUser: (patch: Partial<User>) => void
  logout: () => void
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  tokens: null,
  isAuthenticated: false,

  setUser: (user) => set({ user, isAuthenticated: true }),

  setTokens: async (tokens) => {
    await setAccessToken(tokens.accessToken)
    await setRefreshToken(tokens.refreshToken)
    set({ tokens })
  },

  updateUser: (patch) =>
    set((state) => ({ user: state.user ? { ...state.user, ...patch } : null })),

  logout: async () => {
    await clearTokens()
    set({ user: null, tokens: null, isAuthenticated: false })
  },
}))
