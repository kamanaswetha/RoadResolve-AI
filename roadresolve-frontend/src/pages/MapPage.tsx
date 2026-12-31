import L from 'leaflet'
import { AlertCircle, ArrowRight, LocateFixed, MapPin, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link, useSearchParams } from 'react-router-dom'
import { DamageTypeIcon } from '../components/DamageTypeIcon'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { SeverityBadge, StatusBadge } from '../components/StatusBadge'
import { useReports } from '../context/useReports'
import {
  DAMAGE_TYPES,
  REPAIR_STATUSES,
  SEVERITY_LEVELS,
  type DamageType,
  type RepairStatus,
  type RoadReport,
  type SeverityLevel,
} from '../types/report'
import { formatDate } from '../utils/formatters'
import { createDamageMarkerIcon } from '../utils/leafletIcons'

const DEFAULT_CENTER: [number, number] = [12.968, 77.606]

function MapViewController({
  target,
  selectedId,
  onOpenPopup,
  boundsPoints,
  boundsKey,
  fitNonce,
}: {
  target: [number, number] | null
  selectedId: string | null
  onOpenPopup: (id: string) => void
  boundsPoints: [number, number][]
  boundsKey: string
  fitNonce: number
}) {
  const map = useMap()
  const lastFittedRef = useRef<string>('')

  useEffect(() => {
    if (target && selectedId) {
      let opened = false
      const openTargetPopup = () => {
        if (opened) return
        opened = true
        onOpenPopup(selectedId)
      }
      map.once('moveend', openTargetPopup)
      map.flyTo(target, 15, { duration: 0.55 })
      const fallbackTimer = window.setTimeout(openTargetPopup, 650)
      return () => {
        map.off('moveend', openTargetPopup)
        window.clearTimeout(fallbackTimer)
      }
    }

    const viewSignature = `${fitNonce}:${boundsKey}`
    if (lastFittedRef.current === viewSignature) return
    lastFittedRef.current = viewSignature

    if (boundsPoints.length === 0) {
      map.setView(DEFAULT_CENTER, 12)
      return
    }
    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14)
    } else {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [48, 48], maxZoom: 15 })
    }
  }, [map, target, selectedId, onOpenPopup, boundsPoints, boundsKey, fitNonce])

  return null
}

function ReportPopupContent({ report }: { report: RoadReport }) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const canRenderImage = Boolean(report.imageUrl && report.imageUrl !== failedImageUrl)

  return (
    <div className="overflow-hidden">
      {canRenderImage ? (
        <img
          src={report.imageUrl}
          alt={report.damageType}
          className="h-28 w-full object-cover"
          onError={() => setFailedImageUrl(report.imageUrl ?? null)}
        />
      ) : (
        report.imageId && (
          <div className="flex h-20 w-full flex-col items-center justify-center gap-1 bg-[#EBF0F5] px-3 text-center text-[11px] text-slate-500">
            <DamageTypeIcon type={report.damageType} className="h-5 w-5 text-[#142B45]/50" />
            <span>Photo unavailable</span>
          </div>
        )
      )}
      <div className="space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-bold text-[#142B45]">
            {report.id}
          </span>
          {report.isSample && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              Sample
            </span>
          )}
        </div>
        <p className="text-sm font-bold leading-snug text-[#142B45]">{report.title}</p>
        <p className="text-xs text-slate-500">{report.location}</p>
        {report.landmark && (
          <p className="text-[11px] text-slate-400">{report.landmark}</p>
        )}
        {report.coordinates && (
          <p className="font-mono text-[10px] text-slate-400">
            {report.coordinates.lat.toFixed(5)}, {report.coordinates.lng.toFixed(5)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          <SeverityBadge severity={report.severity} />
          <StatusBadge status={report.status} />
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="text-[11px] text-slate-400">
            {formatDate(report.reportedAt)}
          </span>
          <Link
            to={`/reports/${report.id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A085] hover:underline"
          >
            Details
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  )
}

export function MapPage() {
  const { reports, dataSource, isLoading } = useReports()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedReportId = searchParams.get('reportId')

  const [statusFilter, setStatusFilter] = useState<RepairStatus | 'All'>('All')
  const [severityFilter, setSeverityFilter] = useState<SeverityLevel | 'All'>('All')
  const [damageTypeFilter, setDamageTypeFilter] = useState<DamageType | 'All'>('All')
  const [fitNonce, setFitNonce] = useState(0)

  const markerRefs = useRef<Record<string, L.Marker | null>>({})

  const matchesNonGeoFilters = useMemo(() => {
    return (report: RoadReport) =>
      (statusFilter === 'All' || report.status === statusFilter) &&
      (severityFilter === 'All' || report.severity === severityFilter) &&
      (damageTypeFilter === 'All' || report.damageType === damageTypeFilter)
  }, [statusFilter, severityFilter, damageTypeFilter])

  const filteredReports = useMemo(() => {
    return reports.filter((r) => Boolean(r.coordinates) && matchesNonGeoFilters(r))
  }, [reports, matchesNonGeoFilters])

  const reportsWithoutCoordinatesCount = useMemo(() => {
    return reports.filter((r) => !r.coordinates && matchesNonGeoFilters(r)).length
  }, [reports, matchesNonGeoFilters])

  const selectedReport = useMemo(() => {
    if (!requestedReportId) return null
    return filteredReports.find((r) => r.id === requestedReportId) ?? null
  }, [filteredReports, requestedReportId])

  const requestedReportNotice = useMemo<{
    text: string
    reportId?: string
  } | null>(() => {
    if (!requestedReportId || isLoading || reports.length === 0) return null
    const matched = reports.find((r) => r.id === requestedReportId)
    if (!matched) {
      return { text: `Report #${requestedReportId} was not found.` }
    }
    if (!matched.coordinates) {
      return {
        text: `Report #${requestedReportId} has no GPS coordinates and cannot be shown on the map.`,
        reportId: matched.id,
      }
    }
    if (!selectedReport) {
      return {
        text: `Report #${requestedReportId} is currently hidden by active map filters.`,
      }
    }
    return null
  }, [requestedReportId, isLoading, reports, selectedReport])

  const boundsPoints = useMemo<[number, number][]>(() => {
    return filteredReports
      .filter((r): r is RoadReport & { coordinates: { lat: number; lng: number } } =>
        Boolean(r.coordinates),
      )
      .map((r) => [r.coordinates.lat, r.coordinates.lng])
  }, [filteredReports])

  const boundsKey = useMemo(() => {
    return filteredReports
      .map((r) => `${r.id}:${r.coordinates?.lat ?? ''},${r.coordinates?.lng ?? ''}`)
      .join('|')
  }, [filteredReports])

  const flyTarget: [number, number] | null = selectedReport?.coordinates
    ? [selectedReport.coordinates.lat, selectedReport.coordinates.lng]
    : null

  const openMarkerPopup = useMemo(
    () => (id: string) => {
      markerRefs.current[id]?.openPopup()
    },
    [],
  )

  const selectReport = (reportId: string) => {
    setSearchParams({ reportId }, { replace: true })
  }

  const handleFitAll = () => {
    if (requestedReportId) {
      setSearchParams({}, { replace: true })
    }
    setFitNonce((prev) => prev + 1)
  }

  const hasActiveFilters =
    statusFilter !== 'All' || severityFilter !== 'All' || damageTypeFilter !== 'All'

  const handleResetFilters = () => {
    setStatusFilter('All')
    setSeverityFilter('All')
    setDamageTypeFilter('All')
    if (requestedReportId) {
      setSearchParams({}, { replace: true })
    }
    setFitNonce((prev) => prev + 1)
  }

  return (
    <div className="space-y-5">
      <SampleDataBanner compact />

      {requestedReportNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            {requestedReportNotice.text}
          </span>
          {requestedReportNotice.reportId ? (
            <Link
              to={`/reports/${requestedReportNotice.reportId}`}
              className="font-semibold text-[#142B45] underline hover:text-[#16A085]"
            >
              View Report Details
            </Link>
          ) : (
            hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="font-semibold text-[#142B45] underline hover:text-[#16A085]"
              >
                Reset Filters
              </button>
            )
          )}
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 sm:text-sm">
            <MapPin className="h-4 w-4 text-[#16A085]" />
            <span>
              Showing <strong className="text-[#142B45]">{filteredReports.length}</strong>{' '}
              {dataSource === 'api'
                ? 'persisted road damage locations with GPS coordinates'
                : 'sample road damage locations (illustrative coordinates)'}
              {reportsWithoutCoordinatesCount > 0 && (
                <span className="ml-1.5 text-slate-500">
                  (
                  <Link
                    to="/reports"
                    className="font-semibold text-[#16A085] hover:underline"
                  >
                    {reportsWithoutCoordinatesCount} without coordinates
                  </Link>
                  )
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFitAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:bg-slate-100"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[#16A085]" />
              Fit All
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', ...REPAIR_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status)
                  if (requestedReportId) setSearchParams({}, { replace: true })
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  statusFilter === status
                    ? 'bg-[#142B45] text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value as SeverityLevel | 'All')
                if (requestedReportId) setSearchParams({}, { replace: true })
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#142B45] focus:border-[#16A085] focus:outline-none"
            >
              <option value="All">All Severities</option>
              {SEVERITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by damage type"
              value={damageTypeFilter}
              onChange={(e) => {
                setDamageTypeFilter(e.target.value as DamageType | 'All')
                if (requestedReportId) setSearchParams({}, { replace: true })
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[#142B45] focus:border-[#16A085] focus:outline-none"
            >
              <option value="All">All Damage Types</option>
              {DAMAGE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Interactive Map Container */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
          <div className="relative h-[460px] w-full sm:h-[560px]">
            <MapContainer
              center={DEFAULT_CENTER}
              zoom={12}
              scrollWheelZoom
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapViewController
                target={flyTarget}
                selectedId={selectedReport?.id ?? null}
                onOpenPopup={openMarkerPopup}
                boundsPoints={boundsPoints}
                boundsKey={boundsKey}
                fitNonce={fitNonce}
              />

              {filteredReports.map((report) => {
                if (!report.coordinates) return null
                const isSelected = selectedReport?.id === report.id
                return (
                  <Marker
                    key={report.id}
                    ref={(instance) => {
                      markerRefs.current[report.id] = instance
                    }}
                    position={[report.coordinates.lat, report.coordinates.lng]}
                    icon={createDamageMarkerIcon(report.severity, report.status, isSelected)}
                    eventHandlers={{
                      click: () => selectReport(report.id),
                    }}
                  >
                    <Popup
                      maxWidth={255}
                      minWidth={205}
                      autoPan
                      autoPanPaddingTopLeft={L.point(20, 100)}
                      autoPanPaddingBottomRight={L.point(20, 24)}
                    >
                      <ReportPopupContent report={report} />
                    </Popup>
                  </Marker>
                )
              })}
            </MapContainer>
          </div>

          {/* Map Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-600">
            <span className="font-semibold text-[#142B45]">Pin Legend:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Critical Severity
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> High Severity
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Medium Severity
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#16A085]" /> Resolved / Low
            </span>
          </div>
        </div>

        {/* Location List Panel */}
        <aside className="flex max-h-[612px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-4">
          <div className="border-b border-slate-200 bg-[#F8FAFC] px-4 py-3.5">
            <h2 className="font-display text-sm font-bold text-[#142B45]">
              {dataSource === 'api' ? 'Reported Locations' : 'Reported Locations (Sample)'}
            </h2>
            <p className="text-xs text-slate-500">Select an entry to center the map</p>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {filteredReports.length === 0 ? (
              <div className="space-y-2 p-6 text-center text-xs text-slate-500">
                <p>No reports with GPS coordinates match the active filters.</p>
                {reportsWithoutCoordinatesCount > 0 && (
                  <Link
                    to="/reports"
                    className="inline-block font-semibold text-[#16A085] hover:underline"
                  >
                    View {reportsWithoutCoordinatesCount} report(s) without coordinates
                  </Link>
                )}
              </div>
            ) : (
              filteredReports.map((report) => {
                const active = selectedReport?.id === report.id
                return (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => selectReport(report.id)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      active ? 'bg-[#E7F6F3]/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A085]">
                        <DamageTypeIcon type={report.damageType} className="h-3.5 w-3.5" />
                        {report.damageType}
                      </span>
                      <StatusBadge status={report.status} />
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#142B45]">{report.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{report.location}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono">
                        {report.coordinates
                          ? `${report.coordinates.lat.toFixed(4)}, ${report.coordinates.lng.toFixed(4)}`
                          : 'No GPS'}
                      </span>
                      <SeverityBadge severity={report.severity} />
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
