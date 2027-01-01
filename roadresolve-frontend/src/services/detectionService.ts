import axios from 'axios'
import {
  apiClient,
  COLD_START_READ_TIMEOUT_MS,
  getApiErrorMessage,
  isTimeoutError,
  LONG_OPERATION_TIMEOUT_MS,
} from './apiClient'
import {
  isBackendDetectionAnalyzeResponse,
  isBackendDetectionStatusResponse,
} from './apiMappers'
import type {
  ApiResult,
  BackendDetectionAnalyzeResponse,
  BackendDetectionStatusResponse,
} from '../types/report'

// Allow up to 90s for cold starts and CPU-based ONNX inference without raising the global timeout.
const DETECTION_ANALYZE_TIMEOUT_MS = LONG_OPERATION_TIMEOUT_MS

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
    const response = await apiClient.get('/detection/status', {
      timeout: COLD_START_READ_TIMEOUT_MS,
    })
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
    const timedOut = isTimeoutError(error)

    return {
      data: null,
      source: 'sample',
      message: isModelUnavailable
        ? `${detailMessage}. You can still select a damage category manually and submit the report.`
        : timedOut
          ? 'AI analysis timed out while waiting for the service. Please try again in a moment, or select a damage category manually.'
          : `${detailMessage} AI analysis is unavailable right now; manual reporting still works.`,
    }
  }
}
