import { Link } from 'react-router-dom'
import { Logo } from './Logo'

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-[#142B45] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo variant="light" />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
              AI-Powered Road Damage Detection and Repair Tracking System built to help citizens
              report infrastructure hazards and assist municipal authorities in prioritizing timely
              repairs.
            </p>
            <p className="mt-4 text-xs text-slate-400">
              Note: Sample records and statistics displayed during offline demos are clearly
              labelled as demonstration data.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/dashboard" className="transition-colors hover:text-[#1FB598]">
                  Citizen Dashboard
                </Link>
              </li>
              <li>
                <Link to="/report" className="transition-colors hover:text-[#1FB598]">
                  Report Road Damage
                </Link>
              </li>
              <li>
                <Link to="/reports" className="transition-colors hover:text-[#1FB598]">
                  Browse Reports
                </Link>
              </li>
              <li>
                <Link to="/map" className="transition-colors hover:text-[#1FB598]">
                  Interactive Map
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Administration
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/admin" className="transition-colors hover:text-[#1FB598]">
                  Admin Dashboard
                </Link>
              </li>
              <li className="text-slate-400">FastAPI Integration Ready</li>
              <li className="text-slate-400">OpenStreetMap + Leaflet</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} RoadResolve College Project. Built for academic demonstration.</p>
          <p>React · TypeScript · Tailwind CSS · FastAPI Ready</p>
        </div>
      </div>
    </footer>
  )
}
