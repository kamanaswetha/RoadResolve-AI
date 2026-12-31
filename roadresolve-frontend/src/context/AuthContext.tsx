import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  setInMemoryAuthToken,
  setUnauthorizedAuthHandler,
} from '../services/apiClient'
import { loginAdminApi, logoutAdminApi } from '../services/authService'
import { AuthContext } from './authContextDef'

export function AuthProvider({ children }: { children: ReactNode }) {
  // Store access token in React state memory only (never localStorage or sessionStorage).
  const [token, setToken] = useState<string | null>(null)
  const [username, setUsername] = useState<string | null>(null)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)

  const handleUnauthorized = useCallback(() => {
    setInMemoryAuthToken(null)
    setToken(null)
    setUsername(null)
    setSessionNotice('Your administrator session expired or was signed out. Please log in again.')
  }, [])

  useEffect(() => {
    setUnauthorizedAuthHandler(handleUnauthorized)
    return () => {
      setUnauthorizedAuthHandler(null)
    }
  }, [handleUnauthorized])

  const login = useCallback(async (inputUsername: string, password: string) => {
    setSessionNotice(null)
    const result = await loginAdminApi(inputUsername, password)
    if (!result.data) {
      return {
        ok: false,
        error: result.error || 'Unable to sign in.',
      }
    }

    setInMemoryAuthToken(result.data.access_token)
    setToken(result.data.access_token)
    setUsername(result.data.username)
    return { ok: true, error: null }
  }, [])

  const logout = useCallback(async () => {
    await logoutAdminApi()
    setInMemoryAuthToken(null)
    setToken(null)
    setUsername(null)
    setSessionNotice('You have been signed out.')
  }, [])

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(token && username),
        username,
        sessionNotice,
        login,
        logout,
        clearSessionNotice,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
