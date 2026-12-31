import { Database, RefreshCw, Wifi } from 'lucide-react'
import { useReports } from '../context/useReports'

interface SampleDataBannerProps {
  compact?: boolean
}

export function SampleDataBanner({ compact = false }: SampleDataBannerProps) {
  const { dataSource, refreshFromBackend, isLoading } = useReports()

  if (dataSource === 'api') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B6E4DA] bg-[#E7F6F3] px-4 py-2 text-xs text-[#0E6A58]">
        <div className="flex items-center gap-2">
          <Wifi className="h-4 w-4 shrink-0" />
          <span className="font-semibold">System Online</span>
        </div>
        <button
          type="button"
          onClick={() => void refreshFromBackend()}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#96D7C8] bg-white px-2.5 py-1 font-medium text-[#0E6A58] transition-colors hover:bg-[#D5F0EA] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>
    )
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/90 bg-amber-50/80 text-amber-900 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-xs sm:text-[13px]'
      }`}
    >
      <div className="flex items-start gap-2.5 sm:items-center">
        <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0" />
        <p>
          <strong className="font-semibold">System Offline (Demo Mode):</strong> Displaying
          clearly labelled sample records because the live service is currently unreachable.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void refreshFromBackend()}
        disabled={isLoading}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-60"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        Retry
      </button>
    </div>
  )
}
