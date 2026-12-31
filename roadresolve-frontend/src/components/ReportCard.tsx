import { ArrowRight, Calendar, MapPin } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { RoadReport } from '../types/report'
import { formatDate } from '../utils/formatters'
import { DamageTypeIcon } from './DamageTypeIcon'
import { SeverityBadge, StatusBadge } from './StatusBadge'

interface ReportCardProps {
  report: RoadReport
}

export function ReportCard({ report }: ReportCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const canRenderImage = Boolean(report.imageUrl && report.imageUrl !== failedImageUrl)

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      <div className="relative h-44 w-full overflow-hidden bg-slate-100">
        {canRenderImage ? (
          <img
            src={report.imageUrl}
            alt={`${report.damageType} reported at ${report.location}`}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
            onError={() => setFailedImageUrl(report.imageUrl ?? null)}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#EBF0F5] px-3 text-center text-slate-500">
            <DamageTypeIcon type={report.damageType} className="h-7 w-7 text-[#142B45]/50" />
            <span className="text-xs font-medium">
              {report.imageId ? 'Photo unavailable on server' : 'No photo attached'}
            </span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-[#142B45]/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-xs">
            {report.id}
          </span>
          {report.isSample && (
            <span className="rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700 backdrop-blur-xs">
              Sample
            </span>
          )}
        </div>

        <div className="absolute right-3 bottom-3">
          <StatusBadge status={report.status} />
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A085]">
            <DamageTypeIcon type={report.damageType} className="h-3.5 w-3.5" />
            {report.damageType}
          </div>
          <SeverityBadge severity={report.severity} />
        </div>

        <h3 className="mt-2 line-clamp-1 font-display text-base font-bold text-[#142B45]">
          {report.title}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {report.description}
        </p>

        <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{report.location}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>Reported {formatDate(report.reportedAt)}</span>
          </div>
        </div>

        <Link
          to={`/reports/${report.id}`}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#142B45] transition-colors hover:border-[#142B45] hover:bg-[#142B45] hover:text-white"
        >
          View Details
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  )
}
