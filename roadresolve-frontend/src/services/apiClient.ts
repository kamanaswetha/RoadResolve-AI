import axios from 'axios'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000/api/v1'

export function resolveBackendUrl(path?: string | null): string | undefined {
  const trimmed = path?.trim()
  if (!trimmed) return undefined
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }
  try {
    return new URL(trimmed, API_BASE_URL).toString()
  } catch {
    return undefined
  }
}

export const DEFAULT_API_TIMEOUT_MS = 30000
export const COLD_START_READ_TIMEOUT_MS = 65000
export const LONG_OPERATION_TIMEOUT_MS = 90000

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_API_TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
  },
})

export function isTimeoutError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false
  return (
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT' ||
    error.message.toLowerCase().includes('timeout')
  )
}

let inMemoryAccessToken: string | null = null
let unauthorizedHandler: (() => void) | null = null

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAccessToken = token
}

export function setUnauthorizedAuthHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

apiClient.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.set('Authorization', `Bearer ${inMemoryAccessToken}`)
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      inMemoryAccessToken &&
      !error.config?.url?.includes('/auth/login')
    ) {
      unauthorizedHandler?.()
    }
    return Promise.reject(error)
  },
)

function extractFastApiDetail(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('detail' in data)) {
    return null
  }
  const detail = (data as { detail?: unknown }).detail
  if (typeof detail === 'string' && detail.trim()) {
    return detail.trim()
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((entry) => {
        if (typeof entry !== 'object' || entry === null) return null
        const item = entry as { loc?: unknown; msg?: unknown }
        const msg = typeof item.msg === 'string' ? item.msg.trim() : null
        if (!msg) return null
        if (Array.isArray(item.loc) && item.loc.length > 0) {
          const field = String(item.loc[item.loc.length - 1])
          return field !== 'body' ? `${field}: ${msg}` : msg
        }
        return msg
      })
      .filter((msg): msg is string => Boolean(msg))
    if (messages.length > 0) {
      return messages.join('; ')
    }
  }
  return null
}

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response) {
      const detail = extractFastApiDetail(error.response.data)
      if (detail) {
        return `HTTP ${error.response.status}: ${detail}`
      }
      return `Service returned HTTP ${error.response.status}`
    }
    if (isTimeoutError(error)) {
      return 'The request timed out while waiting for the service. It may be starting up or busy.'
    }
    return 'Service is currently unreachable. Please check your connection and try again.'
  }
  return 'Unexpected network error'
}
