import { AlertTriangle, ExternalLink, MapPin } from 'lucide-react'
import { useState } from 'react'
import type { DuplicateCandidate } from '../types/report'
import { formatDate } from '../utils/formatters'
import { DamageTypeIcon } from './DamageTypeIcon'
import { SeverityBadge, StatusBadge } from './StatusBadge'

interface DuplicateWarningPanelProps {
  candidates: DuplicateCandidate[]
  thresholdMetres: number
  isSubmitting: boolean
  awaitingConfirmation: boolean
  onContinueAnyway: () => void
  onCancelSubmission: () => void
}

function CandidateThumbnail({ candidate }: { candidate: DuplicateCandidate }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const { report } = candidate
  const canRender = Boolean(report.imageUrl && report.imageUrl !== failedUrl)

  if (!canRender) {
    return (
      <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
        <DamageTypeIcon type={report.damageType} className="h-5 w-5" />
      </div>
    )
  }

  return (
    <img
      src={report.imageUrl}
      alt={report.title}
      className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
      onError={() => setFailedUrl(report.imageUrl ?? null)}
    />
  )
}

export function DuplicateWarningPanel({
  candidates,
  thresholdMetres,
  isSubmitting,
  awaitingConfirmation,
  onContinueAnyway,
  onCancelSubmission,
}: DuplicateWarningPanelProps) {
  if (candidates.length === 0) return null

  return (
    <div
      role="region"
      aria-label="Possible duplicate reports nearby"
      className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/80 p-4 text-sm text-amber-950 shadow-xs"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div>
          <h3 className="font-display text-sm font-bold text-[#142B45]">
            Possible Duplicate Report{candidates.length === 1 ? '' : 's'} Found Within{' '}
            {thresholdMetres.toFixed(0)} m
          </h3>
          <p className="mt-0.5 text-xs text-amber-900">
            Review these existing reports to check whether this issue has already been reported.
            Resolved records are marked clearly and may be a recurring issue.
          </p>
        </div>
      </div>

      <ul className="space-y-2.5">
        {candidates.map((candidate) => {
          const { report } = candidate
          return (
            <li
              key={report.id}
              className={`flex flex-col gap-3 rounded-xl border bg-white p-3 sm:flex-row sm:items-center sm:justify-between ${
                candidate.isResolved ? 'border-slate-200 opacity-90' : 'border-amber-200'
              }`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <CandidateThumbnail candidate={candidate} />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-[#142B45] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                      #{report.id}
                    </span>
                    <span className="text-xs font-semibold text-[#16A085]">
                      {report.damageType}
                    </span>
                    <SeverityBadge severity={report.severity} />
                    <StatusBadge status={report.status} />
                    {candidate.isResolved && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Already Resolved
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs font-bold text-[#142B45]">{report.title}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                      {report.location}
                    </span>
                    <span className="font-mono font-semibold text-amber-800">
                      ~{candidate.distanceMetres.toFixed(1)} m away
                    </span>
                    <span>Reported {formatDate(report.reportedAt)}</span>
                  </div>
                </div>
              </div>

              <a
                href={`/reports/${report.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:bg-slate-50"
              >
                View Details
                <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          )
        })}
      </ul>

      {awaitingConfirmation && (
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-amber-200 pt-3">
          <button
            type="button"
            onClick={onCancelSubmission}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel Submission
          </button>
          <button
            type="button"
            onClick={onContinueAnyway}
            disabled={isSubmitting}
            className="rounded-lg bg-[#142B45] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E3E62] disabled:opacity-60"
          >
            {isSubmitting ? 'Submitting...' : 'Continue Submitting Anyway'}
          </button>
        </div>
      )}
    </div>
  )
}
