import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { SAMPLE_REPORTS } from '../data/mockReports'
import { API_BASE_URL } from '../services/apiClient'
import { fromBackendStatus } from '../services/apiMappers'
import { fetchDetectionStatus } from '../services/detectionService'
import { fetchRepairsFromApi, updateRepairStatusOnApi } from '../services/repairsService'
import { fetchReportsFromApi, submitReportToApi } from '../services/reportsService'
import type {
  BackendConnectionState,
  BackendRepairStatusUpdateResponse,
  CreateReportPayload,
  DataSource,
  RepairStatus,
  RoadReport,
} from '../types/report'
import { ReportsContext } from './contextDef'

export function ReportsProvider({ children }: { children: ReactNode }) {
  const [reports, setReports] = useState<RoadReport[]>(SAMPLE_REPORTS)
  const [dataSource, setDataSource] = useState<DataSource>('sample')
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [connection, setConnection] = useState<BackendConnectionState>({
    checked: false,
    reportsOnline: false,
    detectionOnline: false,
    repairsOnline: false,
    baseUrl: API_BASE_URL,
  })

  const refreshFromBackend = useCallback(async () => {
    setIsLoading(true)
    let [reportsRes, detectionRes, repairsRes] = await Promise.all([
      fetchReportsFromApi(),
      fetchDetectionStatus(),
      fetchRepairsFromApi(),
    ])

    // If all initial read-only checks fail (e.g. cold-start 502 while the server wakes up),
    // wait briefly and retry the read-only health/list checks once. Never retry writes.
    if (
      reportsRes.source !== 'api' &&
      detectionRes.source !== 'api' &&
      repairsRes.source !== 'api'
    ) {
      await new Promise((resolve) => window.setTimeout(resolve, 4000))
      ;[reportsRes, detectionRes, repairsRes] = await Promise.all([
        fetchReportsFromApi(),
        fetchDetectionStatus(),
        fetchRepairsFromApi(),
      ])
    }

    const reportsOnline = reportsRes.source === 'api'
    const detectionReachable = detectionRes.source === 'api'
    const detectionOnline =
      detectionReachable &&
      detectionRes.data?.status === 'ready' &&
      detectionRes.data.model_loaded === true
    const repairsOnline = repairsRes.source === 'api'

    const detectionMessage =
      detectionReachable && !detectionOnline
        ? detectionRes.data?.message ||
          detectionRes.message ||
          'Detection endpoint is reachable, but the AI model is unavailable.'
        : detectionRes.message

    setConnection({
      checked: true,
      reportsOnline,
      detectionOnline,
      repairsOnline,
      detectionMessage,
      lastCheckedAt: new Date().toISOString(),
      baseUrl: API_BASE_URL,
    })

    // Use real PostgreSQL records whenever the backend responds with the agreed contract,
    // even when the database table is currently empty. Only show sample data if offline.
    if (reportsOnline && reportsRes.data !== null) {
      const apiItems = reportsRes.data
      setReports((prev) => {
        const sessionPreviews = new Map(
          prev
            .filter((item) => !item.isSample && item.backendId !== undefined && item.imageUrl)
            .map((item) => [item.backendId as number, item.imageUrl as string]),
        )
        return apiItems.map((item) => ({
          ...item,
          imageUrl:
            item.imageUrl ??
            (item.backendId !== undefined ? sessionPreviews.get(item.backendId) : undefined),
        }))
      })
      setDataSource('api')
    } else {
      setReports((prev) => (prev.some((item) => item.isSample) ? prev : SAMPLE_REPORTS))
      setDataSource('sample')
    }

    setIsLoading(false)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshFromBackend()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshFromBackend])

  const createReport = useCallback(
    async (payload: CreateReportPayload) => {
      const apiResult = await submitReportToApi(payload)

      if (apiResult.source !== 'api' || !apiResult.data) {
        return { report: null, apiResult }
      }

      const persistedReport = apiResult.data
      setReports((prev) =>
        dataSource === 'sample' ? [persistedReport] : [persistedReport, ...prev],
      )
      setDataSource('api')
      setConnection((prev) => ({
        ...prev,
        checked: true,
        reportsOnline: true,
        lastCheckedAt: new Date().toISOString(),
      }))

      return { report: persistedReport, apiResult }
    },
    [dataSource],
  )

  const updateReportStatus = useCallback(
    async (reportId: string, status: RepairStatus, note?: string) => {
      const target = reports.find((item) => item.id === reportId)
      if (!target) {
        return {
          data: null,
          source: 'sample' as const,
          message: `Report ${reportId} was not found.`,
        }
      }

      // Never send PATCH requests to FastAPI for local mock/sample IDs.
      if (target.isSample || target.backendId === undefined) {
        const now = new Date().toISOString()
        setReports((prev) =>
          prev.map((report) => {
            if (report.id !== reportId) return report
            return {
              ...report,
              status,
              updatedAt: now,
              timeline: [
                ...report.timeline,
                {
                  id: `${reportId}-t${report.timeline.length + 1}`,
                  status,
                  timestamp: now,
                  note:
                    note?.trim() ||
                    `Status changed to ${status} in sample demo session only (no API call).`,
                  actor: 'Municipal Authority (Demo)',
                },
              ],
            }
          }),
        )

        return {
          data: null,
          source: 'sample' as const,
          message: `Sample report ${reportId} updated for preview only.`,
        }
      }

      const apiResult = await updateRepairStatusOnApi(target.backendId, status, note)
      if (apiResult.source !== 'api' || !apiResult.data?.persisted) {
        return apiResult
      }

      const responseData: BackendRepairStatusUpdateResponse = apiResult.data
      const persistedStatus = fromBackendStatus(responseData.requested_status)
      const persistedNotes = responseData.notes
      const updatedTimestamp = responseData.updated_at ?? new Date().toISOString()

      setReports((prev) =>
        prev.map((report) => {
          if (report.id !== reportId) return report
          return {
            ...report,
            status: persistedStatus,
            repairNotes: persistedNotes,
            updatedAt: updatedTimestamp,
            timeline: [
              ...report.timeline,
              {
                id: `${reportId}-t${report.timeline.length + 1}`,
                status: persistedStatus,
                timestamp: updatedTimestamp,
                note:
                  persistedNotes?.trim() ||
                  `Repair status updated to ${persistedStatus}.`,
                actor: 'Municipal Authority (Admin)',
              },
            ],
          }
        }),
      )

      return apiResult
    },
    [reports],
  )

  const getReportById = useCallback(
    (reportId: string) => reports.find((item) => item.id === reportId),
    [reports],
  )

  return (
    <ReportsContext.Provider
      value={{
        reports,
        dataSource,
        isLoading,
        connection,
        refreshFromBackend,
        createReport,
        updateReportStatus,
        getReportById,
      }}
    >
      {children}
    </ReportsContext.Provider>
  )
}
