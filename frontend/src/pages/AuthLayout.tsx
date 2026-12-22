import { type ReactNode, useMemo } from 'react'
import { Link } from 'react-router'
import { Icon, type IconName } from '../components/Icon'
import { Logo } from '../components/Logo'
import { DEMO_MATCH } from '../live/demoFeed'
import { useLiveMatch } from '../live/useLiveMatch'
import { buildView, oversOf, scoreText } from '../live/view'
import { BallChip, LiveDot, TeamCrest } from './live/bits'

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'zap', title: 'Every ball in under a second', text: 'Drop off the network and you catch up on every ball you missed.' },
  { icon: 'target', title: 'Predict every over', text: '10 points for the right bucket, 3 for the one next to it.' },
  { icon: 'bot', title: 'Ask the match', text: 'Answers from the real ball data, never a made-up stat.' },
]

export function AuthLayout({
  title,
  subtitle,
  pass = 'Fan entry',
  children,
  footer,
}: {
  title: string
  subtitle: string
  /** Right side of the pass header, e.g. the portal being entered. */
  pass?: string
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Showcase />
      <main id="main" className="flex flex-1 flex-col items-center px-4 py-6 sm:px-8 sm:py-12 lg:justify-center">
        {/* The form is a stadium entry pass: floodlit header, perforated tear line, barcode stub. */}
        <div className="w-full max-w-md overflow-hidden rounded-3xl bg-surface shadow-xl ring-1 ring-border">
          <div className="stadium-panel flex items-center justify-between gap-3 px-5 py-3 text-white sm:px-7">
            <span className="font-display text-sm font-bold tracking-[0.22em] uppercase">Match pass</span>
            <span key={pass} className="animate-rise rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-gold uppercase ring-1 ring-white/15">
              {pass}
            </span>
          </div>
          <div className="px-5 pt-5 pb-6 sm:px-7 sm:pt-6">
            <h1 className="font-display text-3xl font-bold tracking-wide uppercase sm:text-4xl">{title}</h1>
            <p className="mt-1 mb-6 text-sm text-muted">{subtitle}</p>
            {children}
          </div>
          <div aria-hidden="true" className="relative">
            <span className="absolute top-0 -left-3 size-6 -translate-y-1/2 rounded-full bg-bg ring-1 ring-border" />
            <span className="absolute top-0 -right-3 size-6 -translate-y-1/2 rounded-full bg-bg ring-1 ring-border" />
            <div className="mx-5 border-t-2 border-dashed border-border" />
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-7">
            <p className="text-sm text-muted">{footer}</p>
            <span
              aria-hidden="true"
              className="h-8 w-20 shrink-0 opacity-60"
              style={{ background: 'repeating-linear-gradient(90deg, var(--text) 0 2px, transparent 2px 4px, var(--text) 4px 5px, transparent 5px 8px, var(--text) 8px 11px, transparent 11px 13px)' }}
            />
          </div>
        </div>
      </main>
    </div>
  )
}

/** Floodlit brand panel with the live score ticking behind the form. Compact band on phones. */
function Showcase() {
  const feed = useLiveMatch()
  const view = useMemo(() => buildView(DEMO_MATCH, feed.balls, feed.target), [feed.balls, feed.target])

  return (
    <aside className="stadium-panel relative isolate overflow-hidden text-white lg:sticky lg:top-0 lg:h-dvh">
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/2 hidden size-[34rem] -translate-x-1/2 rounded-full border border-white/10 lg:block" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/2 hidden h-64 w-24 -translate-x-1/2 rounded-sm bg-[#c8b27a]/10 lg:block" />

      <div className="relative flex h-full flex-col gap-6 px-4 py-5 sm:px-8 lg:px-12 lg:py-10">
        <Link to="/" className="flex min-h-11 w-fit items-center gap-2 text-lg font-bold tracking-tight">
          <Logo className="size-8" />
          <span>
            Krikbuzz <span className="text-ball">Live</span>
          </span>
        </Link>

        <div className="hidden lg:mt-auto lg:block">
          <p className="font-display text-5xl leading-[0.95] font-extrabold tracking-wide uppercase xl:text-6xl">
            Every ball.
            <br />
            Every fan.
            <br />
            <span className="text-gold">Live.</span>
          </p>
        </div>

        {view && (
          <Link
            to="/"
            aria-label={`Live now: ${view.battingTeam.name} ${scoreText(view.current)} after ${oversOf(view.current)} overs. Open the match centre.`}
            className="group block rounded-2xl bg-white/6 p-4 ring-1 ring-white/12 backdrop-blur transition hover:bg-white/10"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-ball px-2.5 py-1 text-[11px] font-bold tracking-[0.16em] uppercase">
                <LiveDot /> Live
              </span>
              <span className="truncate text-xs text-white/60">{DEMO_MATCH.title}</span>
            </div>
            <div className="mt-3 flex items-center gap-3">
              <TeamCrest team={view.battingTeam} />
              <p className="font-display text-4xl leading-none font-bold tabular">
                {scoreText(view.current)} <span className="text-lg font-semibold text-white/60">({oversOf(view.current)})</span>
              </p>
              <ol className="ml-auto hidden gap-1 sm:flex" aria-hidden="true">
                {view.thisOver.slice(-4).map((b) => (
                  <li key={b.seq}>
                    <BallChip ball={b} size="sm" onDark animate />
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-2 text-sm text-white/70">
              {view.need !== null && view.need > 0 ? (
                <>
                  {view.battingTeam.short} need <span className="font-semibold text-gold">{view.need}</span> from {view.ballsLeft} balls
                </>
              ) : (
                <>{view.battingTeam.name} batting first</>
              )}
              <span className="ml-1 text-white/40 transition group-hover:text-white/80">· Watch →</span>
            </p>
          </Link>
        )}

        <ul className="hidden gap-4 lg:grid">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/8 text-gold ring-1 ring-white/10">
                <Icon name={f.icon} />
              </span>
              <div>
                <p className="font-semibold">{f.title}</p>
                <p className="text-sm text-white/60">{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
