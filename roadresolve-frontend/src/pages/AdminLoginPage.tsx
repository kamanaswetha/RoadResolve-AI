import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export function AdminLoginPage() {
  const { isAuthenticated, login, sessionNotice, clearSessionNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const redirectTo =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? ((location.state as { from: string }).from || '/admin')
      : '/admin'

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    clearSessionNotice()

    if (!username.trim() || !password) {
      setErrorMessage('Enter both administrator username and password.')
      return
    }

    setIsSubmitting(true)
    const result = await login(username.trim(), password)
    setIsSubmitting(false)

    if (!result.ok) {
      setErrorMessage(result.error || 'Authentication failed.')
      return
    }

    setPassword('')
    navigate(redirectTo, { replace: true })
  }

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-[#142B45] px-6 py-6 text-white">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#4CE0C2]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Authority Access
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold text-white">
            Administrator Sign In
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Sign in to manage road damage repair statuses and maintenance notes. Citizen report
            submission remains public without login.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5 p-6">
          {sessionNotice && !errorMessage && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            >
              {sessionNotice}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label htmlFor="admin-username" className="block text-sm font-semibold text-[#142B45]">
              Username
            </label>
            <input
              id="admin-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value)
                setErrorMessage(null)
              }}
              placeholder="Enter admin username"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-semibold text-[#142B45]">
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  setErrorMessage(null)
                }}
                placeholder="Enter admin password"
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-3 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#16A085] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#12846E] disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Sign In to Admin Dashboard
              </>
            )}
          </button>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 font-semibold text-[#142B45] hover:text-[#16A085]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Citizen Portal
            </Link>
            <span>Session kept in memory only</span>
          </div>
        </form>
      </div>
    </div>
  )
}
