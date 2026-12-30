import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { SAMPLE_REPORTS } from '../data/mockReports'
import { API_BASE_URL } from '../services/apiClient'
import { fetchDetectionStatus } from '../services/detectionService'
import { fetchRepairsFromApi, updateRepairStatusOnApi } from '../services/repairsService'
import {
  fetchReportsFromApi,
  isRoadReportArray,
  submitReportToApi,
} from '../services/reportsService'
import type {
  BackendConnectionState,
  CreateReportPayload,
  DataSource,
  RepairStatus,
  RoadReport,
} from '../types/report'
import { generateLocalReportId } from '../utils/formatters'
import { ReportsContext } from './contextDef'

const DEFAULT_DEMO_COORDS = { lat: 12.9716, lng: 77.5946 }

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
    const [reportsRes, detectionRes, repairsRes] = await Promise.all([
      fetchReportsFromApi(),
      fetchDetectionStatus(),
      fetchRepairsFromApi(),
    ])

    const reportsOnline = reportsRes.source === 'api'
    const detectionOnline = detectionRes.source === 'api'
    const repairsOnline = repairsRes.source === 'api'

    setConnection({
      checked: true,
      reportsOnline,
      detectionOnline,
      repairsOnline,
      detectionMessage: detectionRes.message,
      lastCheckedAt: new Date().toISOString(),
      baseUrl: API_BASE_URL,
    })

    // Only replace sample data if the backend returns a matching RoadReport[] shape.
    // Otherwise keep sample data clearly labelled rather than inventing a schema mapping.
    if (reportsOnline && isRoadReportArray(reportsRes.data)) {
      setReports(reportsRes.data)
      setDataSource('api')
    } else {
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

  const createReport = useCallback(async (payload: CreateReportPayload) => {
    const apiResult = await submitReportToApi(payload)
    const now = new Date().toISOString()
    const newId = generateLocalReportId()

    const localReport: RoadReport = {
      id: newId,
      title: `${payload.damageType} near ${payload.location.split(',')[0].trim()}`,
      damageType: payload.damageType,
      severity: payload.damageType === 'Pothole' ? 'High' : 'Medium',
      status: 'Pending',
      location: payload.location,
      landmark: payload.landmark?.trim() || undefined,
      coordinates: {
        lat:
          payload.latitude ??
          Number((DEFAULT_DEMO_COORDS.lat + (Math.random() - 0.5) * 0.04).toFixed(5)),
        lng:
          payload.longitude ??
          Number((DEFAULT_DEMO_COORDS.lng + (Math.random() - 0.5) * 0.04).toFixed(5)),
      },
      description: payload.description,
      imageUrl: payload.imagePreviewUrl,
      reportedBy: payload.reportedBy?.trim() || 'Citizen Reporter (Demo)',
      reportedAt: now,
      updatedAt: now,
      isSample: apiResult.source !== 'api',
      timeline: [
        {
          id: `${newId}-t1`,
          status: 'Pending',
          timestamp: now,
          note:
            apiResult.source === 'api'
              ? 'Submitted to FastAPI backend (POST /reports/).'
              : 'Submitted locally in demo session (backend unreachable).',
          actor: 'Citizen Portal',
        },
      ],
    }

    setReports((prev) => [localReport, ...prev])
    return { report: localReport, apiResult }
  }, [])

  const updateReportStatus = useCallback(
    async (reportId: string, status: RepairStatus, note?: string) => {
      const apiResult = await updateRepairStatusOnApi(reportId, status, note)
      const now = new Date().toISOString()

      setReports((prev) =>
        prev.map((report) => {
          if (report.id !== reportId) return report
          const timelineNote =
            note?.trim() ||
            (apiResult.source === 'api'
              ? `Status changed to ${status} via FastAPI backend.`
              : `Status changed to ${status} in local demo session.`)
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
                note: timelineNote,
                actor: 'Municipal Authority (Admin)',
              },
            ],
          }
        }),
      )

      return apiResult
    },
    [],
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
