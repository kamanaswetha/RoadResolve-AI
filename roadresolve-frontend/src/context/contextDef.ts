import { createContext } from 'react'
import type {
  ApiResult,
  BackendConnectionState,
  BackendRepairStatusUpdateResponse,
  CreateReportPayload,
  DataSource,
  RepairStatus,
  RoadReport,
} from '../types/report'

export interface ReportsContextValue {
  reports: RoadReport[]
  dataSource: DataSource
  isLoading: boolean
  connection: BackendConnectionState
  refreshFromBackend: () => Promise<void>
  createReport: (payload: CreateReportPayload) => Promise<{
    report: RoadReport | null
    apiResult: ApiResult<RoadReport | null>
  }>
  updateReportStatus: (
    reportId: string,
    status: RepairStatus,
    note?: string,
  ) => Promise<ApiResult<BackendRepairStatusUpdateResponse | null>>
  getReportById: (reportId: string) => RoadReport | undefined
}

export const ReportsContext = createContext<ReportsContextValue | null>(null)
