import { Menu, PlusCircle, Wifi, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from '../components/Sidebar'
import { useReports } from '../context/useReports'

function getPageTitle(pathname: string): string {
  if (pathname === '/dashboard') return 'Citizen Dashboard'
  if (pathname === '/report') return 'Report Road Damage'
  if (pathname === '/reports') return 'Damage Reports'
  if (pathname.startsWith('/reports/')) return 'Report Details'
  if (pathname === '/map') return 'Road Damage Map'
  if (pathname === '/admin') return 'Admin Dashboard'
  return 'RoadResolve'
}

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  const { connection, dataSource } = useReports()
  const pageTitle = getPageTitle(location.pathname)

  return (
    <div className="flex min-h-screen bg-[#F3F6F9] text-[#0F1F33]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate font-display text-lg font-bold text-[#142B45] sm:text-xl">
              {pageTitle}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:inline-flex ${
                dataSource === 'api'
                  ? 'border-[#B6E4DA] bg-[#E7F6F3] text-[#0E6A58]'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
              title={`API base: ${connection.baseUrl}`}
            >
              {dataSource === 'api' ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  Backend Connected
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  Sample Data Mode
                </>
              )}
            </span>

            {location.pathname !== '/report' && (
              <Link
                to="/report"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A085] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#12846E] sm:text-sm"
              >
                <PlusCircle className="h-4 w-4" />
                <span className="hidden sm:inline">Report Damage</span>
                <span className="sm:hidden">Report</span>
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
