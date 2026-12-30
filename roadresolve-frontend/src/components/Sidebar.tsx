import {
  ClipboardList,
  Home,
  LayoutDashboard,
  MapPin,
  PlusCircle,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { Logo } from './Logo'

interface SidebarProps {
  open: boolean
  onClose: () => void
}

const CITIZEN_ITEMS = [
  { to: '/dashboard', label: 'Citizen Dashboard', icon: LayoutDashboard },
  { to: '/report', label: 'Report Damage', icon: PlusCircle },
  { to: '/reports', label: 'All Reports', icon: ClipboardList },
  { to: '/map', label: 'Damage Map', icon: MapPin },
]

const ADMIN_ITEMS = [
  { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck },
]

export function Sidebar({ open, onClose }: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-[#142B45] text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link to="/" onClick={onClose} aria-label="Go to RoadResolve Home">
          <Logo variant="light" />
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Sidebar Navigation">
        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Citizen Portal
          </p>
          <div className="space-y-1">
            {CITIZEN_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#16A085] text-white shadow-xs'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        </div>

        <div>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Authorities
          </p>
          <div className="space-y-1">
            {ADMIN_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#16A085] text-white shadow-xs'
                        : 'text-slate-300 hover:bg-white/8 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        </div>
      </nav>

      <div className="border-t border-white/10 p-3">
        <Link
          to="/"
          onClick={onClose}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/8 hover:text-white"
        >
          <Home className="h-4 w-4 shrink-0" />
          <span>Back to Landing Page</span>
        </Link>
        <div className="mt-2 rounded-lg bg-white/5 px-3 py-2.5 text-[11px] leading-relaxed text-slate-400">
          <p className="font-semibold text-slate-200">RoadResolve College Project</p>
          <p>Frontend connected to FastAPI contract with sample-data fallback.</p>
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop static sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {/* Mobile slide-over drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            className="fixed inset-0 bg-[#0E2034]/60 backdrop-blur-[1px]"
            onClick={onClose}
            aria-label="Close sidebar overlay"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-xl">{navContent}</aside>
        </div>
      )}
    </>
  )
}
