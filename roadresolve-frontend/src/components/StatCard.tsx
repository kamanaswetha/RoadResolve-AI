import type { LucideIcon } from 'lucide-react'

type StatAccent = 'navy' | 'civic' | 'amber' | 'red' | 'blue'

const ACCENT_STYLES: Record<StatAccent, { iconBg: string; iconText: string; bar: string }> = {
  navy: {
    iconBg: 'bg-[#EBF0F5]',
    iconText: 'text-[#142B45]',
    bar: 'bg-[#142B45]',
  },
  civic: {
    iconBg: 'bg-[#E7F6F3]',
    iconText: 'text-[#16A085]',
    bar: 'bg-[#16A085]',
  },
  amber: {
    iconBg: 'bg-amber-50',
    iconText: 'text-amber-600',
    bar: 'bg-amber-500',
  },
  red: {
    iconBg: 'bg-red-50',
    iconText: 'text-red-600',
    bar: 'bg-red-600',
  },
  blue: {
    iconBg: 'bg-blue-50',
    iconText: 'text-blue-600',
    bar: 'bg-blue-600',
  },
}

interface StatCardProps {
  label: string
  value: string | number
  subtitle?: string
  icon: LucideIcon
  accent?: StatAccent
  isSample?: boolean
}

export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  accent = 'navy',
  isSample = false,
}: StatCardProps) {
  const styles = ACCENT_STYLES[accent]

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow duration-200 hover:shadow-md">
      <div className={`absolute top-0 left-0 h-full w-1 ${styles.bar}`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            {isSample && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                Sample
              </span>
            )}
          </div>
          <p className="mt-2 font-display text-3xl font-bold tracking-tight text-[#142B45]">
            {value}
          </p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${styles.iconBg} ${styles.iconText}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  )
}
