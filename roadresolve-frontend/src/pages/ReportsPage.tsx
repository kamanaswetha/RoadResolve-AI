import {
  LayoutGrid,
  List,
  MapPin,
  RotateCcw,
  Search,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DamageTypeIcon } from '../components/DamageTypeIcon'
import { ReportCard } from '../components/ReportCard'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { SeverityBadge, StatusBadge } from '../components/StatusBadge'
import { useReports } from '../context/useReports'
import {
  DAMAGE_TYPES,
  REPAIR_STATUSES,
  type DamageType,
  type RepairStatus,
} from '../types/report'
import { formatDate } from '../utils/formatters'

export function ReportsPage() {
  const { reports } = useReports()
  const [searchQuery, setSearchQuery] = useState('')
  const [damageFilter, setDamageFilter] = useState<DamageType | 'All'>('All')
  const [statusFilter, setStatusFilter] = useState<RepairStatus | 'All'>('All')
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid')

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return reports.filter((report) => {
      const matchesType = damageFilter === 'All' || report.damageType === damageFilter
      const matchesStatus = statusFilter === 'All' || report.status === statusFilter
      const matchesQuery =
        !query ||
        report.id.toLowerCase().includes(query) ||
        report.title.toLowerCase().includes(query) ||
        report.location.toLowerCase().includes(query) ||
        report.description.toLowerCase().includes(query)
      return matchesType && matchesStatus && matchesQuery
    })
  }, [reports, searchQuery, damageFilter, statusFilter])

  const hasFilters =
    searchQuery.trim() !== '' || damageFilter !== 'All' || statusFilter !== 'All'

  const resetFilters = () => {
    setSearchQuery('')
    setDamageFilter('All')
    setStatusFilter('All')
  }

  return (
    <div className="space-y-6">
      <SampleDataBanner compact />

      {/* Search & Filter Toolbar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by report ID, location, or description..."
              aria-label="Search reports"
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={damageFilter}
              onChange={(e) => setDamageFilter(e.target.value as DamageType | 'All')}
              aria-label="Filter by damage type"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
            >
              <option value="All">All Damage Types</option>
              {DAMAGE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as RepairStatus | 'All')}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              {REPAIR_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#142B45] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                aria-label="Card grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-[#142B45] shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
                aria-label="Table view"
              >
                <List className="h-3.5 w-3.5" />
                Table
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            Showing <strong className="text-[#142B45]">{filteredReports.length}</strong> of{' '}
            {reports.length} reports
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#16A085] hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset filters
            </button>
          )}
        </div>
      </section>

      {/* Results */}
      {filteredReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Search className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-3 font-display text-base font-bold text-[#142B45]">
            No matching reports found
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search term or selecting a different damage type or status.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-lg bg-[#142B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E3E62]"
          >
            Clear Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredReports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Report ID</th>
                  <th className="px-4 py-3">Damage Type</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.map((report) => (
                  <tr key={report.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#142B45]">
                      {report.id}
                      {report.isSample && (
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-500">
                          Sample
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                        <DamageTypeIcon type={report.damageType} className="h-4 w-4 text-[#16A085]" />
                        {report.damageType}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="max-w-[220px] truncate">{report.location}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500">
                      {formatDate(report.reportedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <SeverityBadge severity={report.severity} />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={report.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        to={`/reports/${report.id}`}
                        className="text-xs font-semibold text-[#16A085] hover:underline"
                      >
                        View Details →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
