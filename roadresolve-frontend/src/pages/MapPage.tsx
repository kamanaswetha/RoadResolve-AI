import { ArrowRight, MapPin } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link } from 'react-router-dom'
import { DamageTypeIcon } from '../components/DamageTypeIcon'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { SeverityBadge, StatusBadge } from '../components/StatusBadge'
import { useReports } from '../context/useReports'
import {
  REPAIR_STATUSES,
  type RepairStatus,
  type RoadReport,
} from '../types/report'
import { formatDate } from '../utils/formatters'
import { createDamageMarkerIcon } from '../utils/leafletIcons'

const DEFAULT_CENTER: [number, number] = [12.968, 77.606]

function MapFlyTo({ target }: { target: [number, number] | null }) {
  const map = useMap()
  useEffect(() => {
    if (target) {
      map.flyTo(target, 14, { duration: 0.65 })
    }
  }, [map, target])
  return null
}

export function MapPage() {
  const { reports, dataSource } = useReports()
  const [statusFilter, setStatusFilter] = useState<RepairStatus | 'All'>('All')
  const [selectedReport, setSelectedReport] = useState<RoadReport | null>(null)

  const filteredReports = useMemo(() => {
    return reports.filter(
      (r) =>
        Boolean(r.coordinates) &&
        (statusFilter === 'All' || r.status === statusFilter),
    )
  }, [reports, statusFilter])

  const flyTarget: [number, number] | null = selectedReport?.coordinates
    ? [selectedReport.coordinates.lat, selectedReport.coordinates.lng]
    : null

  return (
    <div className="space-y-5">
      <SampleDataBanner compact />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2 text-xs text-slate-600 sm:text-sm">
          <MapPin className="h-4 w-4 text-[#16A085]" />
          <span>
            Showing <strong className="text-[#142B45]">{filteredReports.length}</strong>{' '}
            {dataSource === 'api'
              ? 'persisted road damage locations with GPS coordinates'
              : 'sample road damage locations (Bengaluru illustrative coordinates)'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...REPAIR_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setStatusFilter(status)
                setSelectedReport(null)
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
              <MapFlyTo target={flyTarget} />

              {filteredReports.map((report) => {
                if (!report.coordinates) return null
                const isSelected = selectedReport?.id === report.id
                return (
                  <Marker
                    key={report.id}
                    position={[report.coordinates.lat, report.coordinates.lng]}
                    icon={createDamageMarkerIcon(report.severity, report.status, isSelected)}
                    eventHandlers={{
                      click: () => setSelectedReport(report),
                    }}
                  >
                    <Popup maxWidth={270} minWidth={230}>
                      <div className="overflow-hidden">
                        {report.imageUrl && (
                          <img
                            src={report.imageUrl}
                            alt={report.damageType}
                            className="h-28 w-full object-cover"
                          />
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
                          <p className="text-sm font-bold leading-snug text-[#142B45]">
                            {report.title}
                          </p>
                          <p className="text-xs text-slate-500">{report.location}</p>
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
              Reported Locations (Sample)
            </h2>
            <p className="text-xs text-slate-500">Select an entry to center the map</p>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {filteredReports.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No locations match the selected status filter.
              </div>
            ) : (
              filteredReports.map((report) => {
                const active = selectedReport?.id === report.id
                return (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => setSelectedReport(report)}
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
