import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  MapPin,
  PlusCircle,
  Wrench,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ReportCard } from '../components/ReportCard'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { StatCard } from '../components/StatCard'
import { useReports } from '../context/useReports'

export function CitizenDashboardPage() {
  const { reports, dataSource } = useReports()
  const isSample = dataSource === 'sample'

  const totalCount = reports.length
  const pendingCount = reports.filter(
    (r) => r.status === 'Pending' || r.status === 'Under Review',
  ).length
  const inProgressCount = reports.filter((r) => r.status === 'In Progress').length
  const resolvedCount = reports.filter((r) => r.status === 'Resolved').length

  const recentReports = [...reports]
    .sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime())
    .slice(0, 6)

  return (
    <div className="space-y-6">
      <SampleDataBanner />

      {/* Welcome / Quick Action Card */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#16A085]">
            Citizen Portal
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-[#142B45]">
            Track Road Hazards in Your Area
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            Review submitted road damage reports, monitor repair progress, or submit a new hazard
            with a photograph and location details.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/report"
            className="inline-flex items-center gap-2 rounded-lg bg-[#16A085] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#12846E]"
          >
            <PlusCircle className="h-4 w-4" />
            Report Road Damage
          </Link>
          <Link
            to="/map"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-[#142B45] transition-colors hover:bg-slate-100"
          >
            <MapPin className="h-4 w-4" />
            View Map
          </Link>
        </div>
      </section>

      {/* Summary Statistics */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Reports"
          value={totalCount}
          subtitle="All submitted road issues"
          icon={ClipboardList}
          accent="navy"
          isSample={isSample}
        />
        <StatCard
          label="Pending Review"
          value={pendingCount}
          subtitle="Pending & Under Review"
          icon={Clock}
          accent="amber"
          isSample={isSample}
        />
        <StatCard
          label="In Progress"
          value={inProgressCount}
          subtitle="Active repair work"
          icon={Wrench}
          accent="blue"
          isSample={isSample}
        />
        <StatCard
          label="Resolved Reports"
          value={resolvedCount}
          subtitle="Verified as completed"
          icon={CheckCircle2}
          accent="civic"
          isSample={isSample}
        />
      </section>

      {/* Recent Reports */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-[#142B45]">Recent Reports</h3>
            <p className="text-xs text-slate-500">
              Latest road damage submissions across the monitoring list
            </p>
          </div>
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16A085] hover:underline"
          >
            Explore all reports
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {recentReports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </div>
      </section>
    </div>
  )
}
