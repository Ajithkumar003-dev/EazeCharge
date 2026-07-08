import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { User, AuthTokens } from '@eazecharge/shared'
import { setAccessToken, clearTokens } from '@/lib/api'

interface UserStore {
  user: User | null
  tokens: AuthTokens | null
  isAuthenticated: boolean

  setUser: (user: User) => void
  setTokens: (tokens: AuthTokens) => void
  updateUser: (patch: Partial<User>) => void
  logout: () => void
}

export const useAuthStore = create<UserStore>()(
  persist(
    (set) => ({
      user: null,
      tokens: null,
      isAuthenticated: false,

      setUser: (user) => set({ user, isAuthenticated: true }),

      setTokens: (tokens) => {
        setAccessToken(tokens.accessToken)
        if (typeof window !== 'undefined') {
          localStorage.setItem('refresh_token', tokens.refreshToken)
        }
        set({ tokens })
      },

      updateUser: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),

      logout: () => {
        clearTokens()
        set({ user: null, tokens: null, isAuthenticated: false })
      },
    }),
    {
      name: 'eazecharge-auth',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? localStorage : ({ getItem: () => null, setItem: () => {}, removeItem: () => {} } as Storage)
      ),
      partialize: (state) => ({
        user: state.user,
        tokens: state.tokens,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        // Re-sync access token into memory after hydration
        if (state?.tokens?.accessToken) {
          setAccessToken(state.tokens.accessToken)
        }
      },
    }
  )
)
