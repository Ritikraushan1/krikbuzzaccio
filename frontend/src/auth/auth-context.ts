import { createContext, useContext } from 'react'
import type { ApiError } from '../lib/api'
import type { User } from '../lib/types'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'error'

export interface AuthContextValue {
  status: AuthStatus
  user: User | null
  /** Set when status is 'error' (e.g. the server is unreachable while restoring a session). */
  error: ApiError | Error | null
  retry: () => void
  login: (email: string, password: string) => Promise<User>
  signup: (input: { name: string; email: string; password: string }) => Promise<User>
  logout: () => void
  logoutAll: () => Promise<void>
  can: (permission: string) => boolean
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
