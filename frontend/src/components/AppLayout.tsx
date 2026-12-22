import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { ADMIN_PERMISSIONS, MANAGER_PERMISSIONS } from '../auth/permissions'
import { Logo } from './Logo'
import { Spinner } from './ui'
import { UserMenu } from './UserMenu'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap ${isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-2 hover:text-text'}`

export function AppLayout() {
  const { status, can, isPreview } = useAuth()
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)
  // Every screen runs edge to edge.
  const frame = 'w-full px-4 sm:px-6 lg:px-8'

  // Move focus to the new page on client-side navigation so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname])

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className={`${frame} flex h-14 items-center gap-1 sm:h-16 sm:gap-2`}>
          <Link to="/" className="mr-1 flex min-h-11 shrink-0 items-center gap-2 font-bold tracking-tight whitespace-nowrap sm:mr-2">
            <Logo />
            <span className="hidden min-[360px]:inline">
              Krikbuzz <span className="text-ball">Live</span>
            </span>
            <span className="sr-only min-[360px]:hidden">Krikbuzz Live</span>
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1">
            <NavLink to="/" end className={navClass}>
              Live
            </NavLink>
            {ADMIN_PERMISSIONS.some(can) ? (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            ) : (
              MANAGER_PERMISSIONS.some(can) && (
                <NavLink to="/manager" className={navClass}>
                  Manager desk
                </NavLink>
              )
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {isPreview && (
              <span className="hidden rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-warning sm:inline" title="Signed in with fake preview data; the backend is not used">
                UI preview
              </span>
            )}
            {status === 'loading' && <Spinner label="Loading account" />}
            {status === 'authenticated' && <UserMenu />}
          </div>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className={`${frame} flex-1 py-4 outline-none sm:py-6`}>
        <Outlet />
      </main>
    </div>
  )
}
