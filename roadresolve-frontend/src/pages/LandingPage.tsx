import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CopyCheck,
  MapPin,
  Radar,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import samplePothole from '../assets/sample-pothole.jpg'
import sampleRepaired from '../assets/sample-repaired.jpg'
import { ReportCard } from '../components/ReportCard'
import { useReports } from '../context/useReports'

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Report Damage',
    description:
      'Upload a road photograph, identify the location and provide damage details. AI assists with identifying potholes and cracks.',
    icon: Camera,
  },
  {
    step: '02',
    title: 'Review & Prioritise',
    description:
      'Authorities review incoming reports, assess severity and prioritise maintenance. Nearby duplicate warnings help reduce repeated complaints.',
    icon: ShieldCheck,
  },
  {
    step: '03',
    title: 'Track Repairs',
    description:
      'Follow repair progress from Pending and Under Review to In Progress and Resolved.',
    icon: ClipboardCheck,
  },
]

const KEY_FEATURES = [
  {
    title: 'AI-Assisted Detection',
    description:
      'Sparrow AI analyses uploaded road photographs to identify potholes and cracks, with manual correction available.',
    icon: Radar,
  },
  {
    title: 'Interactive Damage Mapping',
    description:
      'Explore reported road damage on an interactive map with location details, severity indicators and status filters.',
    icon: MapPin,
  },
  {
    title: 'Duplicate Report Detection',
    description:
      'Identify potentially repeated complaints by comparing damage categories and nearby GPS locations before submission.',
    icon: CopyCheck,
  },
  {
    title: 'Repair Progress Tracking',
    description:
      'Track reported issues through each stage of maintenance, from initial review to resolution.',
    icon: ClipboardCheck,
  },
]

export function LandingPage() {
  const { reports, dataSource, isLoading, connection } = useReports()
  const isLiveBackend = dataSource === 'api'

  const stats = useMemo(() => {
    if (!isLiveBackend) {
      return null
    }
    return {
      total: reports.length,
      pending: reports.filter((r) => r.status === 'Pending').length,
      inReviewOrProgress: reports.filter(
        (r) => r.status === 'Under Review' || r.status === 'In Progress',
      ).length,
      resolved: reports.filter((r) => r.status === 'Resolved').length,
    }
  }, [isLiveBackend, reports])

  const recentReports = useMemo(() => {
    return [...reports]
      .sort((a, b) => {
        const timeDiff =
          new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime()
        if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff
        return (b.backendId ?? 0) - (a.backendId ?? 0)
      })
      .slice(0, 3)
  }, [reports])

  const heroPreviewLink = isLiveBackend ? '/reports' : '/reports/RR-2026-101'

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#B6E4DA] bg-[#E7F6F3] px-3.5 py-1 text-xs font-semibold text-[#0E6A58]">
              <span className="h-2 w-2 rounded-full bg-[#16A085]" />
              Civic-Tech Infrastructure Platform
            </div>

            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-[#142B45] sm:text-5xl sm:leading-[1.12]">
              Safer Roads Through Smarter Reporting &amp; Repair Tracking
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              <strong className="font-semibold text-[#142B45]">RoadResolve</strong> helps
              citizens report damaged roads using photographs and location details. AI assists in
              identifying potholes and cracks, while nearby duplicate warnings, interactive maps
              and repair tracking help authorities manage road maintenance more efficiently.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-lg bg-[#16A085] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#12846E]"
              >
                Report Road Damage
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/reports"
                className="inline-flex items-center gap-2 rounded-lg border border-[#142B45]/20 bg-white px-5 py-3 text-sm font-semibold text-[#142B45] transition-colors hover:border-[#142B45] hover:bg-[#EBF0F5]"
              >
                Explore Reports
              </Link>
              <Link
                to="/map"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:text-[#16A085]"
              >
                <MapPin className="h-4 w-4" />
                Open Damage Map
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#16A085]" />
                AI-Assisted Damage Detection
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#16A085]" />
                GPS-Based Interactive Mapping
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#16A085]" />
                Transparent Repair Tracking
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={samplePothole}
                    alt="Sample reported pothole on an urban road"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute top-3 left-3 rounded-md bg-[#142B45]/90 px-2.5 py-1 text-[11px] font-semibold text-white">
                    Sample Issue Photo
                  </span>
                  <span className="absolute right-3 bottom-3 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                    Illustrative Example
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3 text-xs">
                  <div>
                    <p className="font-semibold text-[#142B45]">Pothole · MG Road Junction</p>
                    <p className="text-slate-500">Illustrative preview record</p>
                  </div>
                  <Link
                    to={heroPreviewLink}
                    className="font-semibold text-[#16A085] hover:underline"
                  >
                    {isLiveBackend ? 'Reports →' : 'Details →'}
                  </Link>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 shadow-xs">
                <img
                  src={sampleRepaired}
                  alt="Sample freshly repaired asphalt road patch"
                  className="h-16 w-24 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E6A58]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Repair Completed (Sample)
                  </span>
                  <p className="mt-0.5 truncate text-sm font-semibold text-[#142B45]">
                    4th Block, Jayanagar
                  </p>
                  <p className="text-xs text-slate-500">Illustrative repair progress example</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Road Maintenance Overview (Live Backend Metrics) */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#142B45] p-6 text-white shadow-sm sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Road Maintenance Overview
              </h2>
              <p className="text-xs text-slate-300">
                {isLoading && !connection.checked
                  ? 'Loading maintenance statistics from the backend...'
                  : isLiveBackend
                    ? 'Live summary derived from persisted road damage reports'
                    : 'Backend is currently offline — live maintenance statistics are unavailable'}
              </p>
            </div>
            {!isLiveBackend && connection.checked && (
              <span className="inline-flex items-center rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-[11px] font-semibold text-amber-200">
                Backend Unavailable
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            <div>
              <p className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {stats ? stats.total.toLocaleString() : '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                Total Reports
              </p>
            </div>
            <div>
              <p className="font-display text-3xl font-extrabold tracking-tight text-amber-300 sm:text-4xl">
                {stats ? stats.pending.toLocaleString() : '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                Pending Reports
              </p>
            </div>
            <div>
              <p className="font-display text-3xl font-extrabold tracking-tight text-sky-300 sm:text-4xl">
                {stats ? stats.inReviewOrProgress.toLocaleString() : '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                Under Review &amp; In Progress
              </p>
            </div>
            <div>
              <p className="font-display text-3xl font-extrabold tracking-tight text-[#4CE0C2] sm:text-4xl">
                {stats ? stats.resolved.toLocaleString() : '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-300 sm:text-sm">
                Resolved Reports
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-[#16A085]">How It Works</p>
          <h2 className="mt-2 font-display text-2xl font-bold text-[#142B45] sm:text-3xl">
            From Road Damage Report to Resolution
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
            A streamlined three-step civic workflow connecting road users and maintenance crews.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition-shadow hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E7F6F3] text-[#16A085]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-display text-2xl font-extrabold text-slate-200">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-lg font-bold text-[#142B45]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* Key Features */}
      <section className="border-y border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16A085]">Key Features</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#142B45] sm:text-3xl">
              Designed for Citizens &amp; Municipal Teams
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {KEY_FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <div
                  key={feature.title}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 transition-colors hover:border-[#16A085]/40 hover:bg-white"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#142B45] text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-[#142B45]">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {feature.description}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Recent Road Damage Reports */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#16A085]">
              {isLiveBackend ? 'RECENT ACTIVITY' : 'OFFLINE PREVIEW · SAMPLE DATA'}
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#142B45] sm:text-3xl">
              Recent Road Damage Reports
            </h2>
          </div>
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#142B45] hover:text-[#16A085]"
          >
            View all reports
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading && !connection.checked ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading recent road damage reports...
          </div>
        ) : isLiveBackend && recentReports.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-semibold text-[#142B45]">
              No road damage reports have been submitted yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Submitted reports will appear here as soon as they are saved.
            </p>
            <Link
              to="/report"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#16A085] px-4 py-2 text-xs font-semibold text-white hover:bg-[#12846E]"
            >
              Submit the First Report
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {recentReports.map((report) => (
              <ReportCard key={report.id} report={report} />
            ))}
          </div>
        )}

        {/* Bottom CTA */}
        <div className="mt-14 flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-7 shadow-xs sm:flex-row sm:items-center sm:p-9">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A085]">
              <TrendingUp className="h-4 w-4" />
              Get Started with RoadResolve
            </div>
            <h3 className="mt-1 font-display text-xl font-bold text-[#142B45] sm:text-2xl">
              Report Road Damage. Follow the Progress.
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Report damaged roads, explore nearby issues and stay informed about repair progress.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center justify-center rounded-lg bg-[#142B45] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E3E62]"
            >
              Citizen Dashboard
            </Link>
            <Link
              to="/admin"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#142B45] transition-colors hover:bg-slate-50"
            >
              Admin Dashboard
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
