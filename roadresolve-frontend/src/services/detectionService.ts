import { apiClient, getApiErrorMessage } from './apiClient'
import type { ApiResult } from '../types/report'

/**
 * Detection service for FastAPI endpoints:
 *   GET  /detection/status
 *   POST /detection/analyze
 *
 * IMPORTANT: Never returns fabricated AI predictions. When the backend is offline,
 * callers receive source: 'sample' and data: null so the UI displays an honest status.
 */

export async function fetchDetectionStatus(): Promise<ApiResult<unknown | null>> {
  try {
    const response = await apiClient.get('/detection/status')
    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: 'Detection service responded (GET /detection/status).',
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}

export async function analyzeRoadImage(
  imageFile: File,
): Promise<ApiResult<unknown | null>> {
  try {
    const formData = new FormData()
    formData.append('file', imageFile)

    const response = await apiClient.post('/detection/analyze', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: 'Response received from POST /detection/analyze.',
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: `${getApiErrorMessage(error)}. AI analysis is unavailable until the backend is running.`,
    }
  }
}
