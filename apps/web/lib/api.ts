import axios, { type AxiosInstance, type AxiosError } from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('access_token')
}

function setAccessToken(token: string) {
  localStorage.setItem('access_token', token)
}

function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('refresh_token')
}

function clearTokens() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
}

let isRefreshing = false
let refreshSubscribers: Array<(token: string) => void> = []

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb)
}

function onRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token))
  refreshSubscribers = []
}

const instance: AxiosInstance = axios.create({
  baseURL: `${BASE_URL}/v1`,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
})

// Request interceptor — attach token
instance.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor — auto-refresh on 401
instance.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as typeof error.config & { _retry?: boolean }

    if (error.response?.status === 401 && !original?._retry) {
      const refreshToken = getRefreshToken()
      if (!refreshToken) {
        clearTokens()
        window.location.href = '/login'
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve) => {
          subscribeTokenRefresh((token) => {
            if (original) {
              original.headers!.Authorization = `Bearer ${token}`
              resolve(instance(original))
            }
          })
        })
      }

      original._retry = true
      isRefreshing = true

      try {
        const { data } = await axios.post(`${BASE_URL}/v1/auth/refresh`, {
          refreshToken,
        })
        setAccessToken(data.accessToken)
        onRefreshed(data.accessToken)
        if (original) {
          original.headers!.Authorization = `Bearer ${data.accessToken}`
          return instance(original)
        }
      } catch {
        clearTokens()
        window.location.href = '/login'
        return Promise.reject(error)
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

export { getAccessToken, setAccessToken, getRefreshToken, clearTokens }
export default instance
