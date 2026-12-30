import { apiClient, getApiErrorMessage } from './apiClient'
import {
  isBackendImageUploadResponse,
  isBackendReportCreateResponse,
  isBackendReportListResponse,
  mapBackendReportToUi,
  toBackendCreatePayload,
} from './apiMappers'
import type {
  ApiResult,
  BackendImageUploadResponse,
  CreateReportPayload,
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
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}

export async function fetchReportsFromApi(): Promise<ApiResult<RoadReport[] | null>> {
  try {
    const response = await apiClient.get('/reports/')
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
      message: response.data.message || 'Connected to GET /reports/',
    }
  } catch (error) {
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
    })

    if (!isBackendReportCreateResponse(response.data) || !response.data.persisted) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Backend did not confirm PostgreSQL persistence for this report.',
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
      message: response.data.message || 'Report saved to PostgreSQL.',
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}
