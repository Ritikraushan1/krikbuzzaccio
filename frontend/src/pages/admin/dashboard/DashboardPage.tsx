import { type ReactNode, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../../auth/auth-context'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { DEMO_MATCH, demoFeed } from '../../../live/demoFeed'
import { isLegal } from '../../../live/score'
import { useLiveMatch } from '../../../live/useLiveMatch'
import { buildView, oversOf, scoreText } from '../../../live/view'
import { BallChip, LiveDot, TeamCrest } from '../../live/bits'
import { managerById, teamShort, useAdminMatches } from '../matches/store'
import { relativeTime } from '../time'
import { Crest } from '../ui'
import { Icon, type IconName } from '../../../components/Icon'
import { BarList, Sparkline, TrendChart } from './charts'
import { type Severity, useControlRoomStats } from './demoStats'

const num = new Intl.NumberFormat('en-IN')
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
const ms = (v: number) => `${Math.round(v)} ms`
const ago = (t: number) => {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000))
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`
}

const SEVERITY: Record<Severity, { icon: IconName; label: string; className: string }> = {
  ok: { icon: 'check', label: 'Healthy', className: 'bg-primary-soft text-primary' },
  warning: { icon: 'warning', label: 'Degraded', className: 'bg-warning-soft text-warning' },
  critical: { icon: 'close', label: 'Down', className: 'bg-danger-soft text-danger' },
}

export function DashboardPage() {
  useDocumentTitle('Control room')
  const { user, can } = useAuth()
  const canMatches = can('match.create') || can('match.update')
  const { stats, resolveFlag } = useControlRoomStats()
  const feed = useLiveMatch()
  const view = useMemo(() => buildView(DEMO_MATCH, feed.balls, feed.target), [feed.balls, feed.target])

  const matches = useAdminMatches()
  const liveMatches = matches.filter((m) => m.status === 'live')
  const upcoming = matches.filter((m) => m.status === 'scheduled').sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  const unassigned = matches.filter((m) => m.status !== 'completed' && m.managerId === null).length
  const fans = stats.fansOnline.at(-1)!.v
  const fansDelta = fans - stats.fansOnline[0].v
  const p95 = stats.fanoutP95.at(-1)!.v
  const chat = stats.chatPerMin.at(-1)!
  const aiShare = stats.commentary.ai / (stats.commentary.ai + stats.commentary.template)
  const askTotal = stats.ask.answered + stats.ask.refused
  const allOk = stats.services.every((s) => s.severity === 'ok')
  const [today] = useState(() => new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()))

  // Predictions for the over that is still open: they pile in until its first ball locks it.
  const open = demoFeed.openOver()
  const ballsIn = view ? view.thisOver.filter(isLegal).length % 6 : 0
  const predictionRows = useMemo(() => {
    const seed = ((open?.innings ?? 1) * 97 + (open?.overNo ?? 0) * 31) % 17
    const total = 1400 + seed * 40 + ballsIn * 520
    const w = [0.28 + seed / 200, 0.47, 0.25 - seed / 200]
    return [
      { label: '0–5 runs', value: Math.round(total * w[0]) },
      { label: '6–10 runs', value: Math.round(total * w[1]) },
      { label: '11+ runs', value: Math.round(total * w[2]) },
    ]
  }, [open?.innings, open?.overNo, ballsIn])
  const predictionTotal = predictionRows.reduce((s, r) => s + r.value, 0)

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">{today}</p>
          <h1 className="font-display text-4xl font-bold tracking-wide uppercase sm:text-5xl">Control room</h1>
          <p className="mt-1 text-sm text-muted">
            Welcome back, {user?.name.split(' ')[0]}. {allOk ? 'All systems normal.' : 'One service needs a look.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/" className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-2">
            <LiveDot className="text-ball" /> Match centre
          </Link>
          {can('match.create') && (
            <Link to="/admin/matches" className="flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover">
              Manage matches
            </Link>
          )}
        </div>
      </div>

      <p className="-mt-2 flex items-center gap-2 text-xs text-muted">
        <span className="rounded bg-warning-soft px-1.5 py-0.5 font-semibold text-warning">Preview</span>
        Numbers are simulated until the backend exposes live metrics.
      </p>

      {/* Service health */}
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Service health">
        {stats.services.map((s) => {
          const sev = SEVERITY[s.severity]
          return (
            <li key={s.name} className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-3 py-2.5">
              <span className={cx('grid size-8 shrink-0 place-items-center rounded-full', sev.className)}>
                <Icon name={sev.icon} className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{s.name}</p>
                <p className="truncate text-xs text-muted">
                  <span className={cx('font-medium', s.severity !== 'ok' && 'text-warning')}>{sev.label}</span> · {s.detail}
                </p>
              </div>
            </li>
          )
        })}
      </ul>

      {/* KPI tiles */}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Live viewers" value={compact.format(fans)} delta={`${fansDelta >= 0 ? '+' : '−'}${compact.format(Math.abs(fansDelta))} in 2 min`} good={fansDelta >= 0}>
          <Sparkline data={stats.fansOnline.map((p) => p.v)} />
        </Kpi>
        <Kpi label="Matches live" value={String(liveMatches.length)} delta={`${upcoming.length} scheduled${unassigned ? ` · ${unassigned} unassigned` : ''}`} good={unassigned === 0}>
          <ul className="flex flex-wrap gap-1" aria-label="Live matches">
            {liveMatches.map((m) => (
              <li key={m.id} className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-ball">
                <LiveDot /> {teamShort(m.teamA)} v {teamShort(m.teamB)}
              </li>
            ))}
          </ul>
        </Kpi>
        <Kpi label="Fan-out p95" value={ms(p95)} delta={p95 < 1000 ? 'Inside the 1 s budget' : 'Over the 1 s budget'} good={p95 < 1000}>
          <Sparkline data={stats.fanoutP95.map((p) => p.v)} color="var(--series-2)" />
        </Kpi>
        <Kpi label="Chat / min" value={num.format(chat)} delta={`${stats.blockedToday} blocked today`}>
          <Sparkline data={stats.chatPerMin} />
        </Kpi>
        <Kpi label="Sign-ups today" value={num.format(stats.signupsToday)} delta="All join as Fan" />
        <Kpi label="AI commentary" value={`${(aiShare * 100).toFixed(1)}%`} delta={`avg ${ms(stats.commentary.avgMs)} · rest used template`} good={aiShare > 0.9} />
      </dl>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: match + realtime */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-2">
          {view && (
            <section aria-labelledby="sim-title" className="stadium-panel overflow-hidden rounded-3xl text-white shadow-xl ring-1 ring-white/10">
              <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3">
                <span className={cx('inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.16em] uppercase', feed.paused ? 'bg-white/15' : 'bg-ball')}>
                  {feed.paused ? <><Icon name="pause" className="size-3" /> Paused</> : <><LiveDot /> Live</>}
                </span>
                <h2 id="sim-title" className="font-display text-lg font-semibold tracking-wide uppercase">
                  Match <span className="text-white/50">·</span> demo
                </h2>
                <span className="ml-auto text-xs text-white/60">{DEMO_MATCH.title} · seq {view.last.seq}</span>
              </div>
              <div className="grid gap-5 px-5 py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="flex items-center gap-4">
                  <TeamCrest team={view.battingTeam} size="lg" />
                  <div>
                    <p className="font-display text-5xl leading-none font-bold tabular">
                      {scoreText(view.current)} <span className="text-xl text-white/60">({oversOf(view.current)})</span>
                    </p>
                    <p className="mt-1 text-sm text-white/70">
                      {view.need !== null && view.need > 0 ? `${view.battingTeam.short} need ${view.need} from ${view.ballsLeft}` : `${view.battingTeam.name} batting first`} · CRR {view.crr.toFixed(2)}
                    </p>
                  </div>
                </div>
                <ol className="flex gap-1.5" aria-label="This over">
                  {view.thisOver.map((b) => (
                    <li key={b.seq}>
                      <BallChip ball={b} onDark size="md" />
                    </li>
                  ))}
                </ol>
              </div>
              {can('match.simulate') ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-white/10 bg-black/20 px-5 py-3">
                  <SimButton onClick={() => demoFeed.setPaused(!feed.paused)} primary>
                    <Icon name={feed.paused ? 'play' : 'pause'} className="size-4" /> {feed.paused ? 'Resume' : 'Pause'}
                  </SimButton>
                  <SimButton onClick={() => demoFeed.step()}>Bowl one ball</SimButton>
                  <div className="ml-auto flex items-center gap-2">
                    <span className="text-xs text-white/60">Speed</span>
                    <div role="group" aria-label="Simulator speed" className="flex rounded-lg bg-white/10 p-0.5">
                      {[1, 2, 5].map((x) => (
                        <button
                          key={x}
                          type="button"
                          aria-pressed={feed.speed === x}
                          onClick={() => demoFeed.setSpeed(x)}
                          className={cx('min-h-9 min-w-11 rounded-md px-2 text-sm font-semibold tabular', feed.speed === x ? 'bg-white text-stadium' : 'text-white/80 hover:text-white')}
                        >
                          {x}×
                        </button>
                      ))}
                    </div>
                    <span className="hidden text-xs text-white/60 tabular sm:inline">ball every {(3 / feed.speed).toFixed(1)} s</span>
                  </div>
                </div>
              ) : (
                <p className="border-t border-white/10 px-5 py-3 text-xs text-white/60">You need the match.simulate permission to control the simulator.</p>
              )}
            </section>
          )}

          <Card title="Fans online" eyebrow="Realtime" note="Last 2 minutes · every 3 s">
            <TrendChart data={stats.fansOnline} label="Fans connected over the last 2 minutes" format={(v) => compact.format(v)} min={Math.floor(Math.min(...stats.fansOnline.map((p) => p.v)) * 0.9)} />
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-muted uppercase">Connections per hub instance</p>
              <BarList rows={stats.instances.map((i) => ({ label: i.name, value: i.connections, note: `${Math.round((i.connections / fans) * 100)}%` }))} format={(v) => num.format(v)} max={fans} />
            </div>
          </Card>

          <Card title="Ball fan-out" eyebrow="Realtime" note="p95 time from ball stored to every fan">
            <TrendChart data={stats.fanoutP95} label="95th percentile fan-out time" format={ms} color="var(--series-2)" threshold={{ value: 1000, label: '1 s budget' }} />
          </Card>
        </div>

        {/* Right: people & AI */}
        <div className="flex min-w-0 flex-col gap-5">
          {canMatches && (
          <Card title="Matches" eyebrow="Live & next up" note={<Link to="/admin/matches" className="font-medium text-primary hover:underline">All →</Link>}>
            <ul className="flex flex-col gap-2">
              {[...liveMatches, ...upcoming.slice(0, 3)].map((m) => {
                const mgr = managerById(m.managerId)
                return (
                  <li key={m.id}>
                    <Link to={`/admin/matches/${m.id}`} className="flex items-center gap-3 rounded-xl border border-border p-2.5 hover:border-primary/50 hover:bg-surface-2">
                      <div className="flex -space-x-2">
                        <Crest name={m.teamA} className="size-8 text-[10px]" />
                        <Crest name={m.teamB} className="size-8 text-[10px]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {m.teamA} vs {m.teamB}
                        </p>
                        <p className={cx('truncate text-xs', mgr ? 'text-muted' : 'font-medium text-warning')}>{mgr ? mgr.name : 'No manager yet'}</p>
                      </div>
                      {m.status === 'live' ? (
                        <span className="flex shrink-0 flex-col items-end">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ball uppercase">
                            <LiveDot /> Live
                          </span>
                          <span className="text-xs text-muted tabular">{compact.format(fans * m.audienceShare)}</span>
                        </span>
                      ) : (
                        <span className="shrink-0 text-xs text-muted">{relativeTime(m.startsAt)}</span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Card>
          )}

          <Card title="Moderation" eyebrow="Needs review" note={`${stats.flagged.length} flagged`}>
            {stats.flagged.length === 0 ? (
              <p className="rounded-xl bg-surface-2 py-6 text-center text-sm text-muted">Queue is clear. Nice.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {stats.flagged.map((f) => (
                  <li key={f.id} className="rounded-xl border border-border p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">@{f.user}</span>
                      <span className="text-muted">{ago(f.at)}</span>
                    </div>
                    <p className="mt-1 text-sm break-words">“{f.text}”</p>
                    <p className="mt-1 text-xs font-medium text-danger">{f.reason}</p>
                    {can('chat.moderate') && (
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => resolveFlag(f.id)} className="min-h-9 flex-1 rounded-lg bg-danger-soft px-2 text-xs font-semibold text-danger hover:brightness-95">
                          Keep blocked
                        </button>
                        <button type="button" onClick={() => resolveFlag(f.id)} className="min-h-9 flex-1 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-surface-2">
                          Allow
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Predictions" eyebrow={open ? `Over ${open.overNo + 1} · open` : 'Between innings'} note={`${num.format(predictionTotal)} in`}>
            <BarList rows={predictionRows} format={(v) => num.format(v)} />
            <p className="mt-3 text-xs text-muted">Locks when the first ball of the over is bowled.</p>
          </Card>

          <Card title="Ask the match" eyebrow="AI guardrails" note={`${compact.format(askTotal)} questions`}>
            <div className="flex h-3 overflow-hidden rounded-full" role="img" aria-label={`${num.format(stats.ask.answered)} answered from data, ${num.format(stats.ask.refused)} refused`}>
              <div className="h-full bg-series-1" style={{ width: `${(stats.ask.answered / askTotal) * 100}%` }} />
              <div className="h-full border-l-2 border-surface bg-series-2" style={{ width: `${(stats.ask.refused / askTotal) * 100}%` }} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="size-2.5 rounded-sm bg-series-1" aria-hidden="true" /> Answered from data
                </dt>
                <dd className="font-display text-2xl font-bold tabular">{num.format(stats.ask.answered)}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="size-2.5 rounded-sm bg-series-2" aria-hidden="true" /> Refused, no data
                </dt>
                <dd className="font-display text-2xl font-bold tabular">{num.format(stats.ask.refused)}</dd>
              </div>
            </dl>
          </Card>

          <Card title="People" eyebrow="Roles" note={can('role.read') ? <Link to="/admin/roles" className="font-medium text-primary hover:underline">Roles →</Link> : undefined}>
            <ul className="divide-y divide-border">
              {stats.roles.map((r) => (
                <li key={r.role} className="flex items-center justify-between py-2 text-sm">
                  <span>{r.role}</span>
                  <span className="font-display text-lg font-bold tabular">{num.format(r.count)}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="Activity" eyebrow="Live log" note={can('audit.read') ? <Link to="/admin/audit" className="font-medium text-primary hover:underline">All →</Link> : undefined}>
            <ol className="flex flex-col gap-3" aria-live="off">
              {stats.activity.map((a) => (
                <li key={a.id} className="flex animate-rise gap-3 text-sm">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
                    <Icon name={a.icon} className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="leading-snug">{a.text}</p>
                    <p className="text-xs text-muted">{ago(a.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Card({ title, eyebrow, note, children }: { title: string; eyebrow: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{eyebrow}</p>
          <h2 className="font-display text-xl font-bold tracking-wide whitespace-nowrap uppercase">{title}</h2>
        </div>
        {note && <div className="pt-1 text-right text-xs text-muted">{note}</div>}
      </div>
      {children}
    </section>
  )
}

function Kpi({ label, value, delta, good, children }: { label: string; value: string; delta: string; good?: boolean; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <dt className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{label}</dt>
      <dd className="mt-1 font-display text-3xl leading-none font-bold tabular sm:text-4xl">{value}</dd>
      <dd className={cx('mt-1 truncate text-xs', good === undefined ? 'text-muted' : good ? 'text-primary' : 'text-danger')}>{delta}</dd>
      {children && <dd className="mt-auto pt-2">{children}</dd>}
    </div>
  )
}

function SimButton({ onClick, primary, children }: { onClick: () => void; primary?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx('inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold', primary ? 'bg-gold text-stadium hover:brightness-105' : 'bg-white/10 text-white hover:bg-white/15')}
    >
      {children}
    </button>
  )
}
