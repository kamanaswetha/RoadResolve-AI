import { apiClient, getApiErrorMessage } from './apiClient'
import {
  isBackendRepairStatusUpdateResponse,
  isBackendReportListResponse,
  mapBackendReportToUi,
  toBackendStatus,
} from './apiMappers'
import type {
  ApiResult,
  BackendRepairStatusUpdateResponse,
  RepairStatus,
  RoadReport,
} from '../types/report'

export async function fetchRepairsFromApi(): Promise<ApiResult<RoadReport[] | null>> {
  try {
    const response = await apiClient.get('/repairs/')
    if (!isBackendReportListResponse(response.data)) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Unexpected response shape from GET /repairs/.',
      }
    }

    const mappedRepairs = response.data.items.map((item) => mapBackendReportToUi(item))
    return {
      data: mappedRepairs,
      rawPayload: response.data,
      source: 'api',
      message: response.data.message || 'Connected to GET /repairs/',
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
  reportId: number,
  status: RepairStatus,
  notes?: string,
): Promise<ApiResult<BackendRepairStatusUpdateResponse | null>> {
  if (!Number.isInteger(reportId) || reportId < 1) {
    return {
      data: null,
      source: 'sample',
      message: 'Repair status updates require a valid persisted integer report ID.',
    }
  }

  try {
    const response = await apiClient.patch(`/repairs/${reportId}/status`, {
      status: toBackendStatus(status),
      notes: notes?.trim() || undefined,
    })

    if (
      !isBackendRepairStatusUpdateResponse(response.data) ||
      !response.data.persisted
    ) {
      return {
        data: null,
        rawPayload: response.data,
        source: 'sample',
        message: 'Backend did not confirm repair status persistence.',
      }
    }

    return {
      data: response.data,
      rawPayload: response.data,
      source: 'api',
      message:
        response.data.message ||
        `Status updated via PATCH /repairs/${reportId}/status.`,
    }
  } catch (error) {
    return {
      data: null,
      source: 'sample',
      message: getApiErrorMessage(error),
    }
  }
}
