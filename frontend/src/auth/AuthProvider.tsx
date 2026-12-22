import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, TOKEN_KEY, api, setUnauthorizedHandler, tokenStore } from '../lib/api'
import type { Session, User } from '../lib/types'
import { readDevPreview, setDevPreview } from './devPreview'
import { RoleMismatchError } from './roles'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState(() => tokenStore.get())
  const [preview, setPreview] = useState(readDevPreview)

  const endSession = useCallback(() => {
    tokenStore.set(null)
    setToken(null)
    queryClient.clear()
  }, [queryClient])

  // Any 401 on an authenticated call (expired/revoked token, disabled account) signs the user out.
  useEffect(() => {
    setUnauthorizedHandler(endSession)
    return () => setUnauthorizedHandler(null)
  }, [endSession])

  // Keep tabs in sync: signing in or out in one tab applies to all.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== TOKEN_KEY) return
      queryClient.clear()
      setToken(e.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [queryClient])

  // Roles/permissions are re-fetched on window focus, so an admin's change shows up without a reload.
  const me = useQuery({
    queryKey: ['me', token],
    queryFn: () => api<{ user: User }>('/api/auth/me').then((r) => r.user),
    enabled: !!token,
    retry: false,
    staleTime: 30_000,
  })

  const startSession = useCallback(
    (session: Session) => {
      tokenStore.set(session.token)
      queryClient.setQueryData(['me', session.token], session.user)
      setToken(session.token)
      return session.user
    },
    [queryClient],
  )

  const value = useMemo<AuthContextValue>(() => {
    if (preview) {
      const perms = new Set(preview.permissions)
      const exit = () => {
        setDevPreview(false)
        setPreview(null)
        queryClient.clear() // drop sample /api/admin data so a real session never sees it
      }
      return {
        status: 'authenticated',
        user: preview,
        error: null,
        retry: () => {},
        login: () => Promise.reject(new Error('Exit the UI preview to log in.')),
        signup: () => Promise.reject(new Error('Exit the UI preview to sign up.')),
        logout: exit,
        logoutAll: async () => exit(),
        can: (p) => perms.has(p),
        isPreview: true,
      }
    }

    let status: AuthStatus
    if (!token) status = 'anonymous'
    else if (me.data) status = 'authenticated'
    else if (me.isError) status = me.error instanceof ApiError && me.error.status === 401 ? 'anonymous' : 'error'
    else status = 'loading'

    const user = status === 'authenticated' ? me.data! : null
    const permissions = new Set(user?.permissions ?? [])

    return {
      status,
      user,
      error: status === 'error' ? me.error : null,
      retry: () => void me.refetch(),
      login: async (email, password, accept) => {
        const session = await api<Session>('/api/auth/login', { method: 'POST', body: { email, password }, auth: false })
        if (accept && !accept(session.user)) throw new RoleMismatchError(session.user)
        return startSession(session)
      },
      signup: async (input) =>
        startSession(await api<Session>('/api/auth/signup', { method: 'POST', body: input, auth: false })),
      logout: endSession,
      logoutAll: async () => {
        await api('/api/auth/logout-all', { method: 'POST' })
        endSession()
      },
      can: (permission) => permissions.has(permission),
      startPreview: () => {
        setDevPreview('super_admin')
        setPreview(readDevPreview())
      },
    }
  }, [token, me, startSession, endSession, preview, queryClient])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
