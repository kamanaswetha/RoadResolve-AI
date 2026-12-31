import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  User,
  Wrench,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DamageTypeIcon } from '../components/DamageTypeIcon'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { SeverityBadge, StatusBadge } from '../components/StatusBadge'
import { useReports } from '../context/useReports'
import { REPAIR_STATUSES } from '../types/report'
import { formatDateTime, getStatusOrderIndex } from '../utils/formatters'

export function ReportDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { getReportById } = useReports()
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const report = id ? getReportById(id) : undefined

  if (!report) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
        <h2 className="font-display text-xl font-bold text-[#142B45]">Report Not Found</h2>
        <p className="mt-2 text-sm text-slate-600">
          We could not find a report with ID{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{id}</code>. It may have
          been cleared from your current browser session.
        </p>
        <Link
          to="/reports"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#142B45] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E3E62]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Reports
        </Link>
      </div>
    )
  }

  const currentStageIndex = getStatusOrderIndex(report.status)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/reports"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition-colors hover:text-[#142B45]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to All Reports
        </Link>

        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#142B45] hover:bg-slate-50"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-[#16A085]" />
          Manage in Admin Dashboard
        </Link>
      </div>

      <SampleDataBanner compact />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Report Card */}
        <div className="space-y-6 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="relative h-64 w-full bg-slate-100 sm:h-80">
              {report.imageUrl && report.imageUrl !== failedImageUrl ? (
                <img
                  src={report.imageUrl}
                  alt={`${report.damageType} at ${report.location}`}
                  className="h-full w-full object-cover"
                  onError={() => setFailedImageUrl(report.imageUrl ?? null)}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#EBF0F5] px-4 text-center text-slate-500">
                  <DamageTypeIcon type={report.damageType} className="h-10 w-10 text-[#142B45]/40" />
                  <span className="text-sm font-medium">
                    {report.imageId
                      ? `Image stored on backend (ID: ${report.imageId})`
                      : 'No photograph attached'}
                  </span>
                  {report.imageId && (
                    <span className="text-xs text-slate-400">
                      The image file could not be loaded from the server.
                    </span>
                  )}
                </div>
              )}

              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <span className="rounded-md bg-[#142B45]/90 px-2.5 py-1 font-mono text-xs font-semibold text-white">
                  {report.id}
                </span>
                {report.isSample && (
                  <span className="rounded-md bg-amber-100/95 px-2.5 py-1 text-xs font-semibold text-amber-900">
                    Sample Record
                  </span>
                )}
              </div>
            </div>

            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16A085]">
                  <DamageTypeIcon type={report.damageType} className="h-4 w-4" />
                  {report.damageType}
                </span>
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={report.severity} size="md" />
                  <StatusBadge status={report.status} size="md" />
                </div>
              </div>

              <h2 className="mt-3 font-display text-2xl font-bold text-[#142B45]">
                {report.title}
              </h2>

              <p className="mt-3 text-sm leading-relaxed text-slate-600">{report.description}</p>

              <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#16A085]" />
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Location
                    </dt>
                    <dd className="font-medium text-slate-800">{report.location}</dd>
                    {report.landmark && (
                      <dd className="text-xs text-slate-500">{report.landmark}</dd>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#16A085]" />
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Reported On
                    </dt>
                    <dd className="font-medium text-slate-800">
                      {formatDateTime(report.reportedAt)}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-[#16A085]" />
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Reported By
                    </dt>
                    <dd className="font-medium text-slate-800">{report.reportedBy}</dd>
                  </div>
                </div>

                {(report.assignedUnit || report.status !== 'Resolved') && (
                  <div className="flex items-start gap-2.5">
                    <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-[#16A085]" />
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Assigned Unit
                      </dt>
                      <dd className="font-medium text-slate-800">
                        {report.assignedUnit || 'Pending assignment'}
                      </dd>
                    </div>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* AI Analysis Panel */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="font-display text-sm font-bold text-[#142B45]">
              AI Analysis
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              AI assists in identifying road damage during submission. The displayed category is
              confirmed by the reporter, and severity is assessed separately.
            </p>
          </div>
        </div>

        {/* Repair Progress & Timeline Column */}
        <div className="space-y-6 lg:col-span-5">
          {/* 4-Stage Progress Stepper */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="font-display text-lg font-bold text-[#142B45]">Repair Progress</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Current stage: <strong className="text-[#142B45]">{report.status}</strong>
            </p>

            <div className="mt-5 grid grid-cols-4 gap-2">
              {REPAIR_STATUSES.map((stage, idx) => {
                const completed = idx < currentStageIndex
                const active = idx === currentStageIndex
                return (
                  <div key={stage} className="text-center">
                    <div
                      className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
                        completed
                          ? 'border-[#16A085] bg-[#16A085] text-white'
                          : active
                            ? 'border-[#142B45] bg-[#142B45] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-400'
                      }`}
                    >
                      {completed ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                    </div>
                    <p
                      className={`mt-2 text-[11px] font-semibold leading-tight ${
                        completed || active ? 'text-[#142B45]' : 'text-slate-400'
                      }`}
                    >
                      {stage}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Activity Timeline */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#142B45]">Activity Timeline</h3>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {report.timeline.length} updates
              </span>
            </div>

            <ol className="mt-5 space-y-5 border-l-2 border-slate-200 pl-5">
              {[...report.timeline].reverse().map((event, idx) => (
                <li key={event.id} className="relative">
                  <span
                    className={`absolute top-1 -left-[27px] h-3.5 w-3.5 rounded-full border-2 border-white ${
                      idx === 0 ? 'bg-[#16A085] ring-2 ring-[#16A085]/25' : 'bg-slate-400'
                    }`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge status={event.status} />
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(event.timestamp)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{event.note}</p>
                  <p className="mt-1 text-xs font-medium text-slate-400">By {event.actor}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Coordinates Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-[#142B45]">Map Coordinates</h3>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {report.coordinates
                    ? `${report.coordinates.lat.toFixed(5)}, ${report.coordinates.lng.toFixed(5)}`
                    : 'Coordinates not provided (manual address only)'}
                </p>
              </div>
              <Link
                to={
                  report.coordinates
                    ? `/map?reportId=${encodeURIComponent(report.id)}`
                    : '/map'
                }
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[#142B45] hover:bg-slate-100"
              >
                {report.coordinates ? 'View on Map' : 'Open Map'}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
