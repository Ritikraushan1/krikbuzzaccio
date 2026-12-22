import { useEffect, useRef } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/auth-context'
import { ADMIN_PERMISSIONS } from '../auth/permissions'
import { Logo } from './Logo'
import { Spinner } from './ui'
import { UserMenu } from './UserMenu'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap ${isActive ? 'bg-primary-soft text-primary' : 'text-muted hover:bg-surface-2 hover:text-text'}`

export function AppLayout() {
  const { status, can } = useAuth()
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const firstRender = useRef(true)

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
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4 sm:h-16 sm:gap-2">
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
            {ADMIN_PERMISSIONS.some(can) && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {status === 'loading' && <Spinner label="Loading account" />}
            {status === 'authenticated' && <UserMenu />}
            {(status === 'anonymous' || status === 'error') && (
              <>
                <Link to="/login" className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-surface-2">
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="hidden min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover sm:flex"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main" ref={mainRef} tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none">
        <Outlet />
      </main>
    </div>
  )
}
