import { apiClient, getApiErrorMessage } from './apiClient'
import type { ApiResult, RepairStatus } from '../types/report'

/**
 * Repairs tracking service for FastAPI endpoints:
 *   GET   /repairs/
 *   PATCH /repairs/{report_id}/status
 *
 * Does not invent response schemas. Updates fall back to local session state
 * when the backend is unavailable.
 */

export async function fetchRepairsFromApi(): Promise<ApiResult<unknown | null>> {
  try {
    const response = await apiClient.get('/repairs/')
    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: 'Connected to GET /repairs/',
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}

export async function updateRepairStatusOnApi(
  reportId: string,
  status: RepairStatus,
  note?: string,
): Promise<ApiResult<unknown | null>> {
  try {
    const response = await apiClient.patch(`/repairs/${encodeURIComponent(reportId)}/status`, {
      status,
      note,
    })

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message: `Status updated via PATCH /repairs/${reportId}/status.`,
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: `${getApiErrorMessage(error)}. Status updated locally in demo session only.`,
    }
  }
}
