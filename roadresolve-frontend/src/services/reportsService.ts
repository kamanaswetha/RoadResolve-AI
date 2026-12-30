import { apiClient, getApiErrorMessage } from './apiClient'
import type { ApiResult, CreateReportPayload, RoadReport } from '../types/report'

/**
 * NOTE: The FastAPI backend is developed separately and response schemas
 * are not finalized yet. This service calls the documented endpoints directly
 * and exposes the raw payload without assuming or fabricating API field names.
 */

export async function fetchReportsFromApi(): Promise<ApiResult<unknown | null>> {
  try {
    const response = await apiClient.get('/reports/')
    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: 'Connected to GET /reports/',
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
): Promise<ApiResult<unknown | null>> {
  try {
    const formData = new FormData()
    formData.append('damage_type', payload.damageType)
    formData.append('location', payload.location)
    formData.append('description', payload.description)
    if (payload.landmark) formData.append('landmark', payload.landmark)
    if (payload.reportedBy) formData.append('reported_by', payload.reportedBy)
    if (payload.latitude !== undefined) {
      formData.append('latitude', String(payload.latitude))
    }
    if (payload.longitude !== undefined) {
      formData.append('longitude', String(payload.longitude))
    }
    if (payload.imageFile) {
      formData.append('image', payload.imageFile)
    }

    const response = await apiClient.post('/reports/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: 'Report sent to POST /reports/.',
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: `${getApiErrorMessage(error)}. Saved locally in this browser session as sample data.`,
    }
  }
}

/**
 * Conservative check: only adapts records if the backend returns an array of objects
 * that look structurally complete. Otherwise keeps sample data visible so nothing breaks.
 */
export function isRoadReportArray(value: unknown): value is RoadReport[] {
  if (!Array.isArray(value)) return false
  if (value.length === 0) return false
  return value.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      'damageType' in item &&
      'location' in item &&
      'status' in item &&
      'coordinates' in item,
  )
}
