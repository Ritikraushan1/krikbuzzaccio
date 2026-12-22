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
  /** With `accept`, a user it rejects gets a RoleMismatchError and no session is started. */
  login: (email: string, password: string, accept?: (user: User) => boolean) => Promise<User>
  signup: (input: { name: string; email: string; password: string }) => Promise<User>
  logout: () => void
  logoutAll: () => Promise<void>
  can: (permission: string) => boolean
  /** DEV only: browse signed-in screens as a super admin without the backend. */
  startPreview?: () => void
  isPreview?: boolean
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
