import axios from 'axios'
import { apiClient, getApiErrorMessage } from './apiClient'
import {
  isBackendDetectionAnalyzeResponse,
  isBackendDetectionStatusResponse,
} from './apiMappers'
import type {
  ApiResult,
  BackendDetectionAnalyzeResponse,
  BackendDetectionStatusResponse,
} from '../types/report'

// Allow extra time for CPU-based ONNX cold start and inference without raising the global timeout.
const DETECTION_ANALYZE_TIMEOUT_MS = 30000

/**
 * Detection service for FastAPI endpoints:
 *   GET  /detection/status
 *   POST /detection/analyze
 *
 * IMPORTANT: Never returns fabricated AI predictions. When the backend is offline,
 * unavailable (HTTP 503), or returns an unexpected payload, callers receive
 * source: 'sample' and data: null so the UI displays an honest status.
 */

export async function fetchDetectionStatus(): Promise<
  ApiResult<BackendDetectionStatusResponse | null>
> {
  try {
    const response = await apiClient.get('/detection/status')
    if (!isBackendDetectionStatusResponse(response.data)) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Detection service returned an unexpected status response format.',
      }
    }

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: response.data.message,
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
): Promise<ApiResult<BackendDetectionAnalyzeResponse | null>> {
  try {
    const formData = new FormData()
    formData.append('file', imageFile)

    const response = await apiClient.post('/detection/analyze', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: DETECTION_ANALYZE_TIMEOUT_MS,
    })

    if (!isBackendDetectionAnalyzeResponse(response.data)) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'AI detection endpoint returned an unexpected response format.',
      }
    }

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: response.data.message,
    }
  } catch (error) {
    const detailMessage = getApiErrorMessage(error)
    const isModelUnavailable =
      axios.isAxiosError(error) && error.response?.status === 503

    return {
      data: null,
      source: 'sample',
      message: isModelUnavailable
        ? `${detailMessage}. You can still select a damage category manually and submit the report.`
        : `${detailMessage}. AI analysis is unavailable right now; manual reporting still works.`,
    }
  }
}
