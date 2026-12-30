import axios from 'axios'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000/api/v1'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 4500,
  headers: {
    Accept: 'application/json',
  },
})

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response) {
      return `Backend returned HTTP ${error.response.status}`
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out while contacting the FastAPI backend'
    }
    return 'FastAPI backend is currently unreachable'
  }
  return 'Unexpected network error'
}
