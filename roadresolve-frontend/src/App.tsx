import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ReportsProvider } from './context/ReportsContext'
import { useAuth } from './context/useAuth'
import { DashboardLayout } from './layouts/DashboardLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { AdminLoginPage } from './pages/AdminLoginPage'
import { CitizenDashboardPage } from './pages/CitizenDashboardPage'
import { LandingPage } from './pages/LandingPage'
import { MapPage } from './pages/MapPage'
import { ReportDamagePage } from './pages/ReportDamagePage'
import { ReportDetailsPage } from './pages/ReportDetailsPage'
import { ReportsPage } from './pages/ReportsPage'

function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />
  }
  return <>{children}</>
}

export function App() {
  return (
    <AuthProvider>
      <ReportsProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
            </Route>

            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<CitizenDashboardPage />} />
              <Route path="/report" element={<ReportDamagePage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/reports/:id" element={<ReportDetailsPage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route
                path="/admin"
                element={
                  <RequireAdmin>
                    <AdminDashboardPage />
                  </RequireAdmin>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ReportsProvider>
    </AuthProvider>
  )
}

export default App
