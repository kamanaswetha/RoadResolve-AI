import { Outlet } from 'react-router-dom'
import { Footer } from '../components/Footer'
import { Navbar } from '../components/Navbar'

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F3F6F9] text-[#0F1F33]">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
