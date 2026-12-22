import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { Button, LoadingState } from '../components/ui'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { useAuth } from './auth-context'
import { devPreviewEnabled } from './devPreview'
import { ADMIN_PERMISSIONS, MANAGER_PERMISSIONS } from './permissions'

function SessionError() {
  const { error, retry, logout, startPreview } = useAuth()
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
      {devPreviewEnabled && startPreview && (
        <div className="mt-4 rounded-xl border border-dashed border-warning/50 bg-warning-soft p-3 text-sm text-warning">
          <p>Backend not running? Look at the admin screens with preview data.</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={startPreview}>
            Preview UI as admin (dev only)
          </Button>
        </div>
      )}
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
  const { can } = useAuth()
  // Point staff at the area that is theirs instead of leaving them stuck.
  const home = ADMIN_PERMISSIONS.some(can) ? { to: '/admin', label: 'Go to the admin console' } : MANAGER_PERMISSIONS.some(can) ? { to: '/manager', label: 'Go to your manager desk' } : { to: '/', label: 'Go to the match centre' }
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-xl font-bold">You don't have access to this page</h1>
      <p className="mt-2 text-sm text-muted">Ask an admin if you think you should.</p>
      <Link to={home.to} className="mt-4 flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover">
        {home.label}
      </Link>
    </div>
  )
}
