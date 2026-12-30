import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ReportsProvider } from './context/ReportsContext'
import { DashboardLayout } from './layouts/DashboardLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { AdminDashboardPage } from './pages/AdminDashboardPage'
import { CitizenDashboardPage } from './pages/CitizenDashboardPage'
import { LandingPage } from './pages/LandingPage'
import { MapPage } from './pages/MapPage'
import { ReportDamagePage } from './pages/ReportDamagePage'
import { ReportDetailsPage } from './pages/ReportDetailsPage'
import { ReportsPage } from './pages/ReportsPage'

export function App() {
  return (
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
            <Route path="/admin" element={<AdminDashboardPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ReportsProvider>
  )
}

export default App
