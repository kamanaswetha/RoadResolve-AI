import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  LogOut,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DamageTypeIcon } from '../components/DamageTypeIcon'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { StatCard } from '../components/StatCard'
import { SeverityBadge, StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/useAuth'
import { useReports } from '../context/useReports'
import {
  DAMAGE_TYPES,
  REPAIR_STATUSES,
  type DamageType,
  type RepairStatus,
} from '../types/report'
import { formatDate } from '../utils/formatters'

export function AdminDashboardPage() {
  const { reports, dataSource, updateReportStatus, connection } = useReports()
  const { username, logout } = useAuth()
  const navigate = useNavigate()
  const isSample = dataSource === 'sample'

  const [searchQuery, setSearchQuery] = useState('')
  const [damageFilter, setDamageFilter] = useState<DamageType | 'All'>('All')
  const [statusFilter, setStatusFilter] = useState<RepairStatus | 'All'>('All')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; tone: 'api' | 'sample' | 'error' } | null>(null)

  const stats = useMemo(() => {
    return {
      total: reports.length,
      pending: reports.filter((r) => r.status === 'Pending' || r.status === 'Under Review').length,
      inProgress: reports.filter((r) => r.status === 'In Progress').length,
      resolved: reports.filter((r) => r.status === 'Resolved').length,
      critical: reports.filter((r) => r.severity === 'Critical' && r.status !== 'Resolved').length,
    }
  }, [reports])

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return reports.filter((report) => {
      const matchesType = damageFilter === 'All' || report.damageType === damageFilter
      const matchesStatus = statusFilter === 'All' || report.status === statusFilter
      const matchesQuery =
        !query ||
        report.id.toLowerCase().includes(query) ||
        report.location.toLowerCase().includes(query) ||
        report.title.toLowerCase().includes(query)
      return matchesType && matchesStatus && matchesQuery
    })
  }, [reports, searchQuery, damageFilter, statusFilter])

  const handleStatusChange = async (reportId: string, nextStatus: RepairStatus) => {
    const target = reports.find((item) => item.id === reportId)
    setUpdatingId(reportId)
    const result = await updateReportStatus(reportId, nextStatus)
    setUpdatingId(null)

    const tone: 'api' | 'sample' | 'error' =
      result.source === 'api'
        ? 'api'
        : target?.isSample || target?.backendId === undefined
          ? 'sample'
          : 'error'

    const text =
      result.message ||
      `Report ${reportId} updated to "${nextStatus}".`

    setToast({ tone, text })

    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev))
    }, 5000)
  }

  const handleLogout = async () => {
    await logout()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs">
        <div className="flex items-center gap-2 text-[#142B45]">
          <ShieldCheck className="h-4 w-4 text-[#16A085]" />
          <span>
            Signed in as <strong className="font-semibold">{username || 'Administrator'}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </button>
      </div>

      <SampleDataBanner />

      {toast && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium sm:text-sm ${
            toast.tone === 'api'
              ? 'border-[#B6E4DA] bg-[#E7F6F3] text-[#0E6A58]'
              : toast.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Stats */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Reports"
          value={stats.total}
          subtitle="Submitted across all wards"
          icon={ClipboardList}
          accent="navy"
          isSample={isSample}
        />
        <StatCard
          label="Needs Review"
          value={stats.pending}
          subtitle="Pending & Under Review"
          icon={Clock}
          accent="amber"
          isSample={isSample}
        />
        <StatCard
          label="In Progress"
          value={stats.inProgress}
          subtitle="Assigned to repair crews"
          icon={Wrench}
          accent="blue"
          isSample={isSample}
        />
        <StatCard
          label="Critical Open"
          value={stats.critical}
          subtitle={`${stats.resolved} resolved total`}
          icon={AlertTriangle}
          accent="red"
          isSample={isSample}
        />
      </section>

      {/* Service Availability Strip */}
      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Reporting Service', online: connection.reportsOnline },
          { label: 'AI Detection', online: connection.detectionOnline },
          { label: 'Repair Tracking', online: connection.repairsOnline },
        ].map((svc) => (
          <div
            key={svc.label}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs"
          >
            <p className="font-semibold text-[#142B45]">{svc.label}</p>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                svc.online
                  ? 'bg-[#E7F6F3] text-[#0E6A58]'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {svc.online ? 'Online' : 'Offline'}
            </span>
          </div>
        ))}
      </section>

      {/* Management Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-[#F8FAFC] p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#142B45]">
                Reports Management Queue
              </h2>
              <p className="text-xs text-slate-500">
                Prioritize road hazards and update repair workflow statuses directly
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64 sm:flex-initial">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID or location..."
                  aria-label="Search admin reports"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs sm:text-sm focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
                />
              </div>

              <select
                value={damageFilter}
                onChange={(e) => setDamageFilter(e.target.value as DamageType | 'All')}
                aria-label="Filter admin reports by damage type"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 sm:text-sm focus:border-[#16A085] focus:outline-none"
              >
                <option value="All">All Types</option>
                {DAMAGE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as RepairStatus | 'All')}
                aria-label="Filter admin reports by status"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 sm:text-sm focus:border-[#16A085] focus:outline-none"
              >
                <option value="All">All Statuses</option>
                {REPAIR_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-white text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3.5">Report ID</th>
                <th className="px-4 py-3.5">Damage &amp; Location</th>
                <th className="px-4 py-3.5">Reported</th>
                <th className="px-4 py-3.5">Severity</th>
                <th className="px-4 py-3.5">Current Status</th>
                <th className="px-4 py-3.5">Update Status</th>
                <th className="px-4 py-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    No reports match your current search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredReports.map((report) => (
                  <tr key={report.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-mono text-xs font-bold text-[#142B45]">
                      {report.id}
                      {report.isSample && (
                        <div className="mt-0.5 font-sans text-[10px] font-medium text-amber-700">
                          Sample
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#16A085]">
                        <DamageTypeIcon type={report.damageType} className="h-3.5 w-3.5" />
                        {report.damageType}
                      </div>
                      <p className="mt-0.5 font-medium text-slate-800">{report.location}</p>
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
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <select
                          value={report.status}
                          disabled={updatingId === report.id}
                          onChange={(e) =>
                            void handleStatusChange(report.id, e.target.value as RepairStatus)
                          }
                          aria-label={`Update status for ${report.id}`}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#142B45] focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none disabled:opacity-60"
                        >
                          {REPAIR_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                        {report.status === 'Resolved' && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A085]" />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        to={`/reports/${report.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:border-[#142B45] hover:bg-[#142B45] hover:text-white"
                      >
                        View
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
