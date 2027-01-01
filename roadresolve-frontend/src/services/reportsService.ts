import axios from 'axios'
import {
  apiClient,
  COLD_START_READ_TIMEOUT_MS,
  getApiErrorMessage,
  isTimeoutError,
  LONG_OPERATION_TIMEOUT_MS,
} from './apiClient'
import {
  isBackendDuplicateCheckResponse,
  isBackendImageUploadResponse,
  isBackendReportCreateResponse,
  isBackendReportListResponse,
  mapBackendDuplicateToUi,
  mapBackendReportToUi,
  toBackendCreatePayload,
  toBackendDamageType,
} from './apiMappers'
import type {
  ApiResult,
  BackendImageUploadResponse,
  CreateReportPayload,
  DamageType,
  DuplicateCheckResult,
  RoadReport,
} from '../types/report'

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024
export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const

export async function uploadReportImage(
  imageFile: File,
): Promise<ApiResult<BackendImageUploadResponse | null>> {
  try {
    const formData = new FormData()
    formData.append('file', imageFile)

    const response = await apiClient.post('/reports/upload-image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: LONG_OPERATION_TIMEOUT_MS,
    })

    if (!isBackendImageUploadResponse(response.data)) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Unexpected response from POST /reports/upload-image.',
      }
    }

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: 'Image uploaded and validated by backend.',
    }
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        data: null,
        source: 'sample',
        message:
          'Report submission timed out while waiting for confirmation. Your report may still have been saved—please check Existing Reports before retrying to avoid creating a duplicate.',
      }
    }
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}

export async function fetchReportsFromApi(): Promise<ApiResult<RoadReport[] | null>> {
  try {
    const response = await apiClient.get('/reports/', {
      timeout: COLD_START_READ_TIMEOUT_MS,
    })
    if (!isBackendReportListResponse(response.data)) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Unexpected response shape from GET /reports/.',
      }
    }

    const mappedReports = response.data.items.map((item) => mapBackendReportToUi(item))
    return {
      data: mappedReports,
      rawPayload: response.data,
      source: 'api',
      message: response.data.message || 'Reports loaded.',
    }
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        data: null,
        source: 'sample',
        message:
          'Report submission timed out while waiting for confirmation. Your report may still have been saved—please check Existing Reports before retrying to avoid creating a duplicate.',
      }
    }
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}

export async function submitReportToApi(
  payload: CreateReportPayload,
): Promise<ApiResult<RoadReport | null>> {
  let uploadedImageId: string | null = null

  if (payload.imageFile) {
    const uploadResult = await uploadReportImage(payload.imageFile)
    if (uploadResult.source !== 'api' || !uploadResult.data) {
      return {
        data: null,
        rawPayload: uploadResult.rawPayload,
        source: 'sample',
        message: uploadResult.message || 'Failed to upload road image.',
      }
    }
    uploadedImageId = uploadResult.data.image_id
  }

  try {
    const requestBody = toBackendCreatePayload(payload, uploadedImageId)
    const response = await apiClient.post('/reports/', requestBody, {
      headers: { 'Content-Type': 'application/json' },
      timeout: LONG_OPERATION_TIMEOUT_MS,
    })

    if (!isBackendReportCreateResponse(response.data) || !response.data.persisted) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Unable to confirm report submission.',
      }
    }

    const mappedReport = mapBackendReportToUi(
      response.data.report,
      payload.imagePreviewUrl,
    )

    return {
      data: mappedReport,
      rawPayload: response.data,
      source: 'api',
      message: response.data.message || 'Report submitted successfully.',
    }
  } catch (error) {
    if (isTimeoutError(error)) {
      return {
        data: null,
        source: 'sample',
        message:
          'Report submission timed out while waiting for confirmation. Your report may still have been saved—please check Existing Reports before retrying to avoid creating a duplicate.',
      }
    }
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}

export async function checkDuplicateReports(
  latitude: number,
  longitude: number,
  damageType: DamageType,
  signal?: AbortSignal,
): Promise<ApiResult<DuplicateCheckResult | null>> {
  try {
    const response = await apiClient.post(
      '/reports/check-duplicates',
      {
        latitude,
        longitude,
        damage_type: toBackendDamageType(damageType),
      },
      {
        headers: { 'Content-Type': 'application/json' },
        signal,
      },
    )

    if (!isBackendDuplicateCheckResponse(response.data)) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Unexpected response from duplicate check endpoint.',
      }
    }

    return {
      data: {
        checked: response.data.checked,
        hasPossibleDuplicates: response.data.has_possible_duplicates,
        thresholdMetres: response.data.threshold_metres,
        candidates: response.data.candidates.map((item) =>
          mapBackendDuplicateToUi(item),
        ),
        message: response.data.message,
      },
      rawPayload: response.data,
      source: 'api',
      message: response.data.message,
    }
  } catch (error) {
    if (axios.isCancel(error)) {
      return {
        data: null,
        source: 'sample',
        message: 'Duplicate check cancelled.',
      }
    }
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}
