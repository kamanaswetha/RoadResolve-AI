import type { RepairStatus, SeverityLevel } from '../types/report'

const STATUS_STYLES: Record<RepairStatus, { bg: string; text: string; dot: string; border: string }> = {
  Pending: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    dot: 'bg-slate-500',
    border: 'border-slate-200',
  },
  'Under Review': {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
    border: 'border-amber-200',
  },
  'In Progress': {
    bg: 'bg-blue-50',
    text: 'text-blue-800',
    dot: 'bg-blue-600',
    border: 'border-blue-200',
  },
  Resolved: {
    bg: 'bg-[#E7F6F3]',
    text: 'text-[#0E6A58]',
    dot: 'bg-[#16A085]',
    border: 'border-[#B6E4DA]',
  },
}

const SEVERITY_STYLES: Record<SeverityLevel, { bg: string; text: string; border: string }> = {
  Low: {
    bg: 'bg-[#E7F6F3]',
    text: 'text-[#0E6A58]',
    border: 'border-[#B6E4DA]',
  },
  Medium: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
  },
  High: {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
  },
  Critical: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
  },
}

interface StatusBadgeProps {
  status: RepairStatus
  size?: 'sm' | 'md'
}

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const style = STATUS_STYLES[status]
  const padding = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-xs'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${padding} ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {status}
    </span>
  )
}

interface SeverityBadgeProps {
  severity: SeverityLevel
  size?: 'sm' | 'md'
}

export function SeverityBadge({ severity, size = 'sm' }: SeverityBadgeProps) {
  const style = SEVERITY_STYLES[severity]
  const padding = size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-xs'

  return (
    <span
      className={`inline-flex items-center rounded-md border font-semibold whitespace-nowrap ${padding} ${style.bg} ${style.text} ${style.border}`}
    >
      {severity}
    </span>
  )
}
