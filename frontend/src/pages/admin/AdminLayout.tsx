import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import { Icon } from '../../components/Icon'
import { Logo } from '../../components/Logo'
import { UserMenu } from '../../components/UserMenu'
import { cx } from '../../lib/cx'
import { LiveDot } from '../live/bits'
import { CONSOLES, type ConsoleArea, ConsoleContext, useConsole } from './console'
import { useControlRoomStats } from './dashboard/demoStats'
import { GlobalSearch } from './GlobalSearch'
import { useMyMatches } from './manager/useMyMatches'

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })

/** Staff console shell (sidebar + global header with search). /admin and /manager each mount their own. */
export function AdminLayout({ area }: { area: ConsoleArea }) {
  return (
    <ConsoleContext.Provider value={CONSOLES[area]}>
      <ConsoleShell />
    </ConsoleContext.Provider>
  )
}

function ConsoleShell() {
  const { isPreview } = useAuth()
  const { area, base, label } = useConsole()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const { stats } = useControlRoomStats()
  const { live: liveMatches } = useMyMatches()
  const live = liveMatches.length
  const viewers = area === 'admin' ? stats.fansOnline.at(-1)!.v : liveMatches.reduce((s, m) => s + stats.fansOnline.at(-1)!.v * m.audienceShare, 0)

  // New page: close the drawer, go to the top and move focus to the content so screen readers announce it.
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setDrawer(false)
  }
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname])

  useEffect(() => {
    if (!drawer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawer])

  return (
    <div className="min-h-dvh bg-bg lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <a href="#admin-main" className="sr-only z-50 rounded-lg bg-primary px-4 py-2 text-primary-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>

      {/* Sidebar: fixed column on desktop, slide-in drawer below lg. */}
      {drawer && <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setDrawer(false)} aria-hidden="true" />}
      <aside
        id="admin-sidebar"
        aria-label={`${label} navigation`}
        className={cx(
          'fixed inset-y-0 left-0 z-50 flex w-72 flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-auto lg:translate-x-0',
          'stadium-panel text-white',
          drawer ? 'translate-x-0 shadow-2xl' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between gap-2 border-b border-white/10 px-5">
          <Link to={base} className="flex min-h-11 items-center gap-2 font-bold tracking-tight whitespace-nowrap">
            <Logo className="size-7" />
            <span>
              Krikbuzz <span className="text-ball">Live</span>
            </span>
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-gold uppercase">{label}</span>
          </Link>
          <button type="button" onClick={() => setDrawer(false)} className="grid size-10 place-items-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden">
            <Icon name="close" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>

        <SidebarNav liveCount={live} flagged={stats.flagged.length} />

        <div className="border-t border-white/10 p-3">
          <Link to="/" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white">
            <LiveDot className="text-ball" />
            Open match centre
            <Icon name="external" className="ml-auto size-4 text-white/50" />
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
          <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-expanded={drawer}
              aria-controls="admin-sidebar"
              className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-surface-2 lg:hidden"
            >
              <Icon name="menu" />
              <span className="sr-only">Open menu</span>
            </button>
            <GlobalSearch />
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              <Link
                to={`${base}/matches?status=live`}
                className="hidden min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium hover:bg-surface-2 md:flex"
                title={area === 'admin' ? 'Matches live and fans watching' : 'Your live matches and fans watching'}
              >
                <LiveDot className="text-ball" />
                <span className="tabular">{live} live</span>
                <span className="text-muted">·</span>
                <Icon name="eye" className="size-4 text-muted" />
                <span className="tabular">{compact.format(viewers)}</span>
              </Link>
              {area === 'admin' && (
                <Link to="/admin/moderation" className="relative grid size-11 place-items-center rounded-xl hover:bg-surface-2">
                  <Icon name="bell" />
                  {stats.flagged.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 grid min-w-5 place-items-center rounded-full bg-ball px-1 text-[10px] leading-5 font-bold text-white tabular">
                      {stats.flagged.length}
                    </span>
                  )}
                  <span className="sr-only">{stats.flagged.length} messages waiting for moderation</span>
                </Link>
              )}
              {isPreview && <span className="hidden rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-warning xl:inline">UI preview</span>}
              <UserMenu />
            </div>
          </div>
        </header>

        <main id="admin-main" ref={mainRef} tabIndex={-1} className="flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function SidebarNav({ liveCount, flagged }: { liveCount: number; flagged: number }) {
  const { can } = useAuth()
  const { nav, base } = useConsole()
  const badges: Record<string, number> = { [`${base}/matches`]: liveCount, '/admin/moderation': flagged }
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4">
      {nav.map((g) => {
        const items = g.items.filter((i) => i.anyOf.some(can))
        if (!items.length) return null
        return (
          <div key={g.label} className="mb-5">
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-[0.16em] text-white/40 uppercase">{g.label}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map((i) => (
                <li key={i.to}>
                  <NavLink
                    to={i.to}
                    end={i.end}
                    className={({ isActive }) =>
                      cx(
                        'group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition',
                        isActive ? 'bg-white text-stadium shadow-lg' : 'text-white/75 hover:bg-white/8 hover:text-white',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon name={i.icon} className={cx('size-[18px]', isActive ? 'text-primary' : 'text-white/60 group-hover:text-white')} />
                        {i.label}
                        {badges[i.to] > 0 && (
                          <span
                            className={cx(
                              'ml-auto rounded-full px-2 py-0.5 text-[11px] font-bold tabular',
                              isActive ? 'bg-primary-soft text-primary' : i.to.endsWith('/matches') ? 'bg-ball text-white' : 'bg-gold text-stadium',
                            )}
                          >
                            {badges[i.to]}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}
