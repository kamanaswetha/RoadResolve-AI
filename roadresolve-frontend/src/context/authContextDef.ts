import { createContext } from 'react'

export interface AuthContextValue {
  isAuthenticated: boolean
  username: string | null
  sessionNotice: string | null
  login: (
    username: string,
    password: string,
  ) => Promise<{ ok: boolean; error: string | null }>
  logout: () => Promise<void>
  clearSessionNotice: () => void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
