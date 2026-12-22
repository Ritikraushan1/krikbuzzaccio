import { Navigate, Outlet, useLocation } from 'react-router'
import { Button, LoadingState } from '../components/ui'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useAuth } from './auth-context'

function SessionError() {
  const { error, retry, logout } = useAuth()
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-4 py-16 text-center" role="alert">
      <p className="font-semibold">We couldn't restore your session</p>
      <p className="text-sm text-muted">{error?.message}</p>
      <div className="flex gap-2">
        <Button onClick={retry}>Try again</Button>
        <Button variant="secondary" onClick={logout}>
          Sign out
        </Button>
      </div>
    </div>
  )
}

/** Signed-in users only; everyone else goes to /login and comes back afterwards. */
export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <LoadingState label="Checking your session…" />
  if (status === 'error') return <SessionError />
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

/** Login/signup pages: a signed-in user is sent on to where they were going. */
export function RequireGuest() {
  const { status } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <LoadingState label="Checking your session…" />
  if (status === 'authenticated') {
    const from = (location.state as { from?: Location } | null)?.from
    return <Navigate to={from ? `${from.pathname}${from.search}` : '/'} replace />
  }
  return <Outlet />
}

/** UI gate only: the server enforces every permission again. */
export function RequirePermission({ anyOf }: { anyOf: string[] }) {
  const { can } = useAuth()
  if (!anyOf.some(can)) return <Forbidden />
  return <Outlet />
}

export function Forbidden() {
  useDocumentTitle('No access')
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-bold">You don't have access to this page</h1>
      <p className="mt-2 text-sm text-muted">Ask an admin if you think you should.</p>
    </div>
  )
}
