import axios, { type AxiosInstance, type AxiosError } from 'axios'
import * as SecureStore from 'expo-secure-store'

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001'

const ACCESS_KEY = 'eaze_access_token'
const REFRESH_KEY = 'eaze_refresh_token'

export function getAccessToken(): string | null {
  // SecureStore is sync-only for reading; we cache in memory for request interceptors
  return _memoryToken
}

let _memoryToken: string | null = null

export async function setAccessToken(token: string) {
  _memoryToken = token
  await SecureStore.setItemAsync(ACCESS_KEY, token)
}

export async function setRefreshToken(token: string) {
  await SecureStore.setItemAsync(REFRESH_KEY, token)
}

export async function loadTokensFromSecureStore() {
  const access = await SecureStore.getItemAsync(ACCESS_KEY)
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY)
  if (access) _memoryToken = access
  return { accessToken: access, refreshToken: refresh }
}

export async function clearTokens() {
  _memoryToken = null
  await SecureStore.deleteItemAsync(ACCESS_KEY)
  await SecureStore.deleteItemAsync(REFRESH_KEY)
}

let isRefreshing = false
let refreshQueue: Array<(t: string) => void> = []

const instance: AxiosInstance = axios.create({
  baseURL: `${BASE_URL}/v1`,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
})

instance.interceptors.request.use((config) => {
  if (_memoryToken) config.headers.Authorization = `Bearer ${_memoryToken}`
  return config
})

instance.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const orig = error.config as typeof error.config & { _retry?: boolean }
    if (error.response?.status === 401 && !orig?._retry) {
      const refreshToken = await SecureStore.getItemAsync(REFRESH_KEY)
      if (!refreshToken) { await clearTokens(); return Promise.reject(error) }

      if (isRefreshing) {
        return new Promise((resolve) => {
          refreshQueue.push((token) => { if (orig) { orig.headers!.Authorization = `Bearer ${token}`; resolve(instance(orig)) } })
        })
      }

      orig._retry = true
      isRefreshing = true
      try {
        const { data } = await axios.post(`${BASE_URL}/v1/auth/refresh`, { refreshToken })
        await setAccessToken(data.accessToken)
        refreshQueue.forEach((cb) => cb(data.accessToken))
        refreshQueue = []
        if (orig) { orig.headers!.Authorization = `Bearer ${data.accessToken}`; return instance(orig) }
      } catch {
        await clearTokens()
      } finally {
        isRefreshing = false
      }
    }
    return Promise.reject(error)
  }
)

export const api = {
  get: <T>(url: string, params?: Record<string, unknown>) =>
    instance.get<T>(url, { params }).then((r) => r.data),
  post: <T>(url: string, body?: unknown) =>
    instance.post<T>(url, body).then((r) => r.data),
  put: <T>(url: string, body?: unknown) =>
    instance.put<T>(url, body).then((r) => r.data),
  patch: <T>(url: string, body?: unknown) =>
    instance.patch<T>(url, body).then((r) => r.data),
  delete: <T>(url: string) =>
    instance.delete<T>(url).then((r) => r.data),
}

export default instance
