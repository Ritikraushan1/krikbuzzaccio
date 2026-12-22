import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../../auth/auth-context'
import { Icon } from '../../../components/Icon'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { DEMO_MATCH } from '../../../live/demoFeed'
import { useLiveMatch } from '../../../live/useLiveMatch'
import { buildView, oversOf, scoreText } from '../../../live/view'
import { BallChip, LiveDot } from '../../live/bits'
import { useControlRoomStats } from '../dashboard/demoStats'
import { type AdminMatch, setupProgress } from '../matches/store'
import { relativeTime } from '../time'
import { Crest, PreviewNote, StatTile } from '../ui'
import { useMyMatches } from './useMyMatches'

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

/** Match manager's home: what's on air, what's next, and what still needs doing. */
export function ManagerHomePage() {
  useDocumentTitle('Today')
  const { user } = useAuth()
  const { me, live, upcoming, done } = useMyMatches()
  const { stats } = useControlRoomStats()
  const feed = useLiveMatch()
  const view = useMemo(() => buildView(DEMO_MATCH, feed.balls, feed.target), [feed.balls, feed.target])
  const [now] = useState(() => new Date())
  const fans = stats.fansOnline.at(-1)!.v
  const myViewers = live.reduce((s, m) => s + fans * m.audienceShare, 0)
  const pendingSteps = upcoming.reduce((s, m) => s + (setupProgress(m).total - setupProgress(m).done), 0)
  const today = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)

  return (
    <>
      <div className="mb-6">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">{today}</p>
        <h1 className="font-display text-4xl font-bold tracking-wide uppercase sm:text-5xl">
          {greeting(now.getHours())}, {user?.name.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {live.length ? `You're on air with ${live.length} match${live.length > 1 ? 'es' : ''}.` : upcoming.length ? `Next up ${relativeTime(upcoming[0].startsAt)}.` : 'Nothing scheduled for you yet.'}
        </p>
      </div>
      <PreviewNote>Your matches and stats are sample data until the matches API is connected.</PreviewNote>

      {!me && (
        <p className="mb-5 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning">
          Your account isn't linked to a match manager profile yet, so no matches are assigned to you.
        </p>
      )}

      <dl className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label="On air" value={live.length} hint={live.length ? `${compact.format(myViewers)} watching` : 'No live match'} tone={live.length ? 'live' : undefined} />
        <StatTile label="Upcoming" value={upcoming.length} hint={upcoming[0] ? `Next ${relativeTime(upcoming[0].startsAt)}` : 'Nothing scheduled'} />
        <StatTile label="Setup to do" value={pendingSteps} hint={pendingSteps ? 'Checklist steps left' : 'All matches ready'} tone={pendingSteps ? 'warning' : 'good'} />
        <StatTile label="Completed" value={done.length} hint="Matches you ran" />
      </dl>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          {live.length === 0 ? (
            <section className="stadium-panel flex flex-col items-start gap-3 rounded-3xl p-6 text-white">
              <Icon name="live" className="size-8 text-white/50" />
              <h2 className="font-display text-3xl font-bold tracking-wide uppercase">You're off air</h2>
              <p className="text-sm text-white/70">When one of your matches goes live, its control room shows up here.</p>
            </section>
          ) : (
            live.map((m) => <OnAirCard key={m.id} match={m} viewers={fans * m.audienceShare} view={m.id === 'demo' ? view : null} />)
          )}
        </div>

        <section aria-labelledby="next-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="next-title" className="font-display text-xl font-bold tracking-wide uppercase">
              Next up
            </h2>
            <Link to="/manager/schedule" className="text-xs font-medium text-primary hover:underline">
              Schedule →
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="rounded-xl bg-surface-2 px-3 py-8 text-center text-sm text-muted">No upcoming matches assigned to you.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {upcoming.map((m) => {
                const p = setupProgress(m)
                return (
                  <li key={m.id}>
                    <Link to={`/manager/matches/${m.id}`} className="block rounded-xl border border-border p-3 hover:border-primary/50 hover:bg-surface-2">
                      <div className="flex items-center gap-3">
                        <div className="flex -space-x-2">
                          <Crest name={m.teamA} className="size-9 text-[10px]" />
                          <Crest name={m.teamB} className="size-9 text-[10px]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {m.teamA} vs {m.teamB}
                          </p>
                          <p className="flex items-center gap-1 text-xs text-muted">
                            <Icon name="clock" className="size-3.5" /> {relativeTime(m.startsAt)} · {m.format}
                          </p>
                        </div>
                        <Icon name="chevron" className="size-4 text-muted" />
                      </div>
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-muted">Pre-match setup</span>
                          <span className={cx('font-semibold tabular', p.done === p.total ? 'text-primary' : 'text-warning')}>
                            {p.done}/{p.total}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {p.steps.map((ok, i) => (
                            <span key={i} className={cx('h-1.5 flex-1 rounded-full', ok ? 'bg-primary' : 'bg-surface-2')} />
                          ))}
                        </div>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

function OnAirCard({ match: m, viewers, view }: { match: AdminMatch; viewers: number; view: ReturnType<typeof buildView> }) {
  return (
    <section className="stadium-panel overflow-hidden rounded-3xl text-white shadow-xl ring-1 ring-white/10">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-ball px-2.5 py-1 text-[11px] font-bold tracking-[0.16em] uppercase">
          <LiveDot /> On air
        </span>
        <span className="font-display text-lg font-semibold tracking-wide uppercase">
          {m.teamA} vs {m.teamB}
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-white/70">
          <Icon name="eye" className="size-3.5" /> {compact.format(viewers)} watching
        </span>
      </div>
      <div className="flex flex-col gap-5 px-5 py-6 md:flex-row md:items-center">
        {view ? (
          <div className="min-w-0 flex-1">
            <p className="font-display text-6xl leading-none font-bold tabular">
              {scoreText(view.current)} <span className="text-2xl text-white/60">({oversOf(view.current)})</span>
            </p>
            <p className="mt-2 text-sm text-white/70">
              {view.battingTeam.name} batting
              {view.need !== null && view.need > 0 && ` · need ${view.need} from ${view.ballsLeft}`}
            </p>
            <ol className="mt-3 flex gap-1.5" aria-label="This over">
              {view.thisOver.map((b) => (
                <li key={b.seq}>
                  <BallChip ball={b} onDark />
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="flex-1 text-sm text-white/70">Live scoring for this match isn't in the preview yet.</p>
        )}
        <Link
          to={`/manager/matches/${m.id}`}
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gold px-5 font-semibold text-stadium hover:brightness-105"
        >
          <Icon name="live" className="size-5" /> Open control room
        </Link>
      </div>
    </section>
  )
}
