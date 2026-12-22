import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Icon, type IconName } from '../../../components/Icon'
import { Button } from '../../../components/ui'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { DEMO_MATCH, demoFeed, type Outcome } from '../../../live/demoFeed'
import { isLegal } from '../../../live/score'
import type { WicketType } from '../../../live/types'
import { useLiveMatch } from '../../../live/useLiveMatch'
import { buildView, oversOf, scoreText } from '../../../live/view'
import { BallChip, LiveDot } from '../../live/bits'
import { useControlRoomStats } from '../dashboard/demoStats'
import { type AdminMatch, COMMENTATORS, emptySetup, managerById, OVERS, setStatus, setupProgress, updateSetup, useAdminMatches } from '../matches/store'
import { dateTime, relativeTime } from '../time'
import { Crest, PersonAvatar, PreviewNote } from '../ui'
import { useConsole } from '../console'
import { useMyMatches } from './useMyMatches'

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })

export function MatchControlPage() {
  const { id } = useParams()
  const match = useAdminMatches().find((m) => m.id === id)
  const { canRun } = useMyMatches()
  const { base } = useConsole()
  useDocumentTitle(match ? `${match.teamA} vs ${match.teamB}` : 'Match')

  if (!match) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-16 text-center">
        <Icon name="matches" className="size-10 text-muted" />
        <p className="font-semibold">Match not found</p>
        <Link to={`${base}/matches`} className="text-sm font-medium text-primary hover:underline">
          Back to matches
        </Link>
      </div>
    )
  }

  const allowed = canRun(match)
  const manager = managerById(match.managerId)

  return (
    <>
      <Link to={`${base}/matches`} className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted hover:text-text">
        <Icon name="back" className="size-4" /> {base === '/manager' ? 'My matches' : 'Matches'}
      </Link>

      <header className="mb-5 flex flex-wrap items-center gap-4">
        <div className="flex -space-x-3">
          <Crest name={match.teamA} className="size-14 text-sm" />
          <Crest name={match.teamB} className="size-14 text-sm" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-[0.14em] text-muted uppercase">
            <StatusPill match={match} />
            {match.format} · {OVERS[match.format]} overs
          </p>
          <h1 className="font-display text-3xl leading-tight font-bold tracking-wide uppercase sm:text-4xl">
            {match.teamA} <span className="text-muted">vs</span> {match.teamB}
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1">
              <Icon name="pin" className="size-4" /> {match.venue}
            </span>
            <span className="inline-flex items-center gap-1">
              <Icon name="calendar" className="size-4" /> {dateTime.format(new Date(match.startsAt))}
            </span>
            <span className="inline-flex items-center gap-1.5">
              {manager ? <PersonAvatar name={manager.name} className="size-5 text-[9px]" /> : <Icon name="warning" className="size-4 text-warning" />}
              {manager?.name ?? 'No manager'}
            </span>
          </p>
        </div>
      </header>

      {!allowed && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning">
          <Icon name="warning" className="size-4 shrink-0" /> This match is run by {manager?.name ?? 'someone else'}. You can look, but only they or an admin can change it.
        </p>
      )}

      {/* Keyed by id: moving between matches (e.g. from search) starts with fresh local state. */}
      {match.status === 'scheduled' && <PreMatchSetup key={match.id} match={match} allowed={allowed} />}
      {match.status === 'live' && <LiveControl key={match.id} match={match} allowed={allowed} />}
      {match.status === 'completed' && <Summary match={match} />}
    </>
  )
}

function StatusPill({ match }: { match: AdminMatch }) {
  if (match.status === 'live')
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-ball px-2 py-0.5 text-white">
        <LiveDot /> Live
      </span>
    )
  return <span className={cx('rounded-full px-2 py-0.5', match.status === 'scheduled' ? 'bg-info-soft text-info' : 'bg-surface-2')}>{match.status}</span>
}

// --- Pre-match ---------------------------------------------------------------

function PreMatchSetup({ match: m, allowed }: { match: AdminMatch; allowed: boolean }) {
  const s = m.setup ?? emptySetup()
  const p = setupProgress(m)
  const ready = p.done === p.total
  const [checking, setChecking] = useState(false)
  const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (checkTimer.current) clearTimeout(checkTimer.current)
  }, [])

  // Real names only for the demo squads; other teams' sheets arrive with the teams API.
  const squad = (team: string) => DEMO_MATCH.players.filter((x) => x.team === team).map((x) => x.name)

  const runCheck = () => {
    setChecking(true)
    checkTimer.current = setTimeout(() => {
      updateSetup(m.id, { streamCheckedAt: new Date().toISOString() })
      setChecking(false)
    }, 1200)
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <ol className="flex min-w-0 flex-col gap-4">
        <Step n={1} icon="coin" title="Toss" done={p.steps[0]} summary={s.toss && `${s.toss.winner} won, chose to ${s.toss.elected}`}>
          <p className="mb-2 text-sm text-muted">Who won the toss?</p>
          <div className="grid grid-cols-2 gap-2">
            {[m.teamA, m.teamB].map((t) => (
              <Choice key={t} on={s.toss?.winner === t} disabled={!allowed} onClick={() => updateSetup(m.id, { toss: { winner: t, elected: s.toss?.elected ?? 'bat' } })}>
                <Crest name={t} className="size-7 text-[9px]" /> {t}
              </Choice>
            ))}
          </div>
          {s.toss && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(['bat', 'bowl'] as const).map((e) => (
                <Choice key={e} on={s.toss?.elected === e} disabled={!allowed} onClick={() => updateSetup(m.id, { toss: { winner: s.toss!.winner, elected: e } })}>
                  Chose to {e}
                </Choice>
              ))}
            </div>
          )}
        </Step>

        <Step n={2} icon="users" title="Playing XI" done={p.steps[1]} summary={`${s.xiConfirmed.length} of 2 teams confirmed`}>
          <div className="grid gap-3 md:grid-cols-2">
            {[m.teamA, m.teamB].map((t) => {
              const ok = s.xiConfirmed.includes(t)
              return (
                <div key={t} className={cx('rounded-xl border p-3', ok ? 'border-primary bg-primary-soft/40' : 'border-border')}>
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <Crest name={t} className="size-6 text-[8px]" /> {t}
                  </p>
                  {squad(t).length ? (
                    <ol className="mb-3 grid grid-cols-1 gap-x-3 text-xs text-muted sm:grid-cols-2">
                      {squad(t).map((name, i) => (
                        <li key={name} className="truncate tabular">
                          {i + 1}. {name}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <div className="mb-3">
                      <ol className="flex flex-wrap gap-1" aria-label="11 player slots">
                        {Array.from({ length: 11 }, (_, i) => (
                          <li key={i} className={cx('grid size-7 place-items-center rounded-full text-[11px] font-semibold tabular', ok ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
                            {i + 1}
                          </li>
                        ))}
                      </ol>
                      <p className="mt-2 text-xs text-muted">Team sheet comes from the teams API; confirm once you have it.</p>
                    </div>
                  )}
                  <Button
                    size="sm"
                    variant={ok ? 'secondary' : 'primary'}
                    disabled={!allowed}
                    onClick={() => updateSetup(m.id, { xiConfirmed: ok ? s.xiConfirmed.filter((x) => x !== t) : [...s.xiConfirmed, t] })}
                  >
                    <Icon name={ok ? 'checkCircle' : 'check'} className="size-4" /> {ok ? 'XI confirmed' : 'Confirm XI'}
                  </Button>
                </div>
              )
            })}
          </div>
        </Step>

        <Step n={3} icon="mic" title="Commentary desk" done={p.steps[2]} summary={`${s.commentators.length} commentator${s.commentators.length === 1 ? '' : 's'}${s.aiCommentary ? ' + AI lines' : ''}`}>
          <div className="flex flex-wrap gap-2">
            {COMMENTATORS.map((c) => {
              const on = s.commentators.includes(c.id)
              return (
                <Choice key={c.id} on={on} disabled={!allowed} onClick={() => updateSetup(m.id, { commentators: on ? s.commentators.filter((x) => x !== c.id) : [...s.commentators, c.id] })}>
                  <PersonAvatar name={c.name} className="size-6 text-[9px]" /> {c.name}
                </Choice>
              )
            })}
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={s.aiCommentary} disabled={!allowed} onChange={(e) => updateSetup(m.id, { aiCommentary: e.target.checked })} className="size-4 accent-[var(--primary)]" />
            AI writes a line for every ball (grounded in the ball data, never blocks the feed)
          </label>
        </Step>

        <Step n={4} icon="wifi" title="Stream check" done={p.steps[3]} summary={s.streamCheckedAt && `Passed ${relativeTime(s.streamCheckedAt)}`}>
          <p className="mb-3 text-sm text-muted">Sends a test ball through the WebSocket hub and times how long fans take to get it.</p>
          {s.streamCheckedAt ? (
            <p className="flex items-center gap-2 rounded-xl bg-primary-soft px-3 py-2 text-sm text-primary">
              <Icon name="checkCircle" className="size-4" /> Fan-out 212 ms on both hub instances. Replay from seq works.
            </p>
          ) : (
            <Button variant="secondary" loading={checking} disabled={!allowed} onClick={runCheck}>
              <Icon name="wifi" className="size-4" /> {checking ? 'Checking…' : 'Run stream check'}
            </Button>
          )}
        </Step>
      </ol>

      <aside className="flex flex-col gap-4">
        <div className="stadium-panel sticky top-20 rounded-3xl p-5 text-white">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-white/60 uppercase">Starts {relativeTime(m.startsAt)}</p>
          <p className="mt-1 font-display text-5xl font-bold tabular">
            {p.done}/{p.total}
          </p>
          <p className="text-sm text-white/70">checklist steps done</p>
          <div className="mt-3 flex gap-1">
            {p.steps.map((ok, i) => (
              <span key={i} className={cx('h-2 flex-1 rounded-full', ok ? 'bg-gold' : 'bg-white/15')} />
            ))}
          </div>
          <button
            type="button"
            disabled={!ready || !allowed}
            onClick={() => setStatus(m.id, 'live')}
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ball font-semibold hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon name="live" className="size-5" /> Go live
          </button>
          {!ready && <p className="mt-2 text-center text-xs text-white/60">Finish every step to go live.</p>}
        </div>
      </aside>
    </div>
  )
}

function Step({ n, icon, title, done, summary, children }: { n: number; icon: IconName; title: string; done: boolean; summary?: string | false; children: ReactNode }) {
  return (
    <li className={cx('rounded-2xl border bg-surface p-4 shadow-sm sm:p-5', done ? 'border-primary/40' : 'border-border')}>
      <div className="mb-3 flex items-center gap-3">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', done ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
          <Icon name={done ? 'check' : icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">Step {n}</p>
          <h2 className="font-display text-xl leading-tight font-bold tracking-wide uppercase">{title}</h2>
        </div>
        {summary && <span className={cx('ml-auto hidden text-right text-xs sm:block', done ? 'text-primary' : 'text-muted')}>{summary}</span>}
      </div>
      {children}
    </li>
  )
}

function Choice({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'flex min-h-11 items-center gap-2 rounded-xl border-2 px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60',
        on ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:border-primary/50',
      )}
    >
      {children}
    </button>
  )
}

// --- Live --------------------------------------------------------------------

const RUN_KEYS = [0, 1, 2, 3, 4, 6]
const WICKETS: { type: WicketType; label: string }[] = [
  { type: 'bowled', label: 'Bowled' },
  { type: 'caught', label: 'Caught' },
  { type: 'lbw', label: 'LBW' },
  { type: 'run_out', label: 'Run out' },
]
const TEMPLATES = ['Rain delay: covers are on, back in about 15 minutes.', 'Strategic timeout: 2 minutes.', 'Innings break: chase starts in 10 minutes.', 'Bad light: play is paused.']

function LiveControl({ match: m, allowed }: { match: AdminMatch; allowed: boolean }) {
  const feed = useLiveMatch()
  const { stats } = useControlRoomStats()
  const view = useMemo(() => buildView(DEMO_MATCH, feed.balls, feed.target), [feed.balls, feed.target])
  const [wicketMenu, setWicketMenu] = useState(false)
  const [lastAction, setLastAction] = useState('')
  const [note, setNote] = useState('')
  const [sent, setSent] = useState<{ text: string; at: number }[]>([])
  const viewers = stats.fansOnline.at(-1)!.v * m.audienceShare
  const scored = m.id === 'demo' && view

  const record = (o: Outcome, label: string) => {
    demoFeed.recordBall(o)
    setWicketMenu(false)
    setLastAction(`Recorded: ${label}`)
  }

  const announce = (e?: FormEvent, text = note) => {
    e?.preventDefault()
    const t = text.trim()
    if (!t) return
    demoFeed.announce(t)
    setSent((s) => [{ text: t, at: Date.now() }, ...s].slice(0, 5))
    setNote('')
  }

  const open = demoFeed.openOver()
  // After an innings ends, the last over shown belongs to the old innings and no longer counts.
  const legalThisOver = view && (!open || open.innings === view.last.innings) ? view.thisOver.filter(isLegal).length : 6

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-5">
        {/* Scoreboard */}
        <section className="stadium-panel overflow-hidden rounded-3xl text-white shadow-xl ring-1 ring-white/10">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3 text-xs">
            <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-bold tracking-wider uppercase', feed.paused && scored ? 'bg-white/15' : 'bg-ball')}>
              {feed.paused && scored ? <Icon name="pause" className="size-3" /> : <LiveDot />} {feed.paused && scored ? 'Simulator paused' : 'Live'}
            </span>
            <span className="flex items-center gap-1.5 text-white/70">
              <Icon name="eye" className="size-3.5" /> {compact.format(viewers)} watching
            </span>
            {scored && <span className="ml-auto font-mono text-white/50">seq {view.last.seq}</span>}
          </div>
          {scored ? (
            <div className="flex flex-col gap-4 px-5 py-5 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-display text-6xl leading-none font-bold tabular">
                  {scoreText(view.current)} <span className="text-2xl text-white/60">({oversOf(view.current)})</span>
                </p>
                <p className="mt-2 text-sm text-white/70">
                  {view.battingTeam.name} batting · CRR {view.crr.toFixed(2)}
                  {view.need !== null && view.need > 0 && ` · need ${view.need} from ${view.ballsLeft}`}
                </p>
              </div>
              <ol className="flex gap-1.5" aria-label="This over">
                {view.thisOver.map((b) => (
                  <li key={b.seq}>
                    <BallChip ball={b} onDark size="lg" />
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <p className="px-5 py-8 text-sm text-white/70">Ball-by-ball scoring for this match isn't in the preview. The India vs Australia demo match has the full control room.</p>
          )}
        </section>

        {/* Manual scoring */}
        {scored && (
          <section aria-labelledby="pad-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">Over {view.last.overNo + 1}</p>
                <h2 id="pad-title" className="font-display text-xl font-bold tracking-wide uppercase">
                  Score a ball
                </h2>
              </div>
              {!feed.paused && (
                <button type="button" onClick={() => demoFeed.setPaused(true)} disabled={!allowed} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-warning-soft px-3 text-xs font-semibold text-warning disabled:opacity-50">
                  <Icon name="pause" className="size-3.5" /> Simulator is bowling too. Pause it
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {RUN_KEYS.map((r) => (
                <PadKey
                  key={r}
                  tone={r === 4 ? 'four' : r === 6 ? 'six' : 'run'}
                  disabled={!allowed}
                  onClick={() => record({ runsBat: r, extras: 0, extraType: null, wicket: null }, r === 0 ? 'dot ball' : r === 4 ? 'FOUR' : r === 6 ? 'SIX' : `${r} run${r > 1 ? 's' : ''}`)}
                >
                  {r === 0 ? '•' : r}
                </PadKey>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <PadKey tone="extra" disabled={!allowed} onClick={() => record({ runsBat: 0, extras: 1, extraType: 'wide', wicket: null }, 'wide')}>
                Wide
              </PadKey>
              <PadKey tone="extra" disabled={!allowed} onClick={() => record({ runsBat: 0, extras: 1, extraType: 'no_ball', wicket: null }, 'no-ball')}>
                No-ball
              </PadKey>
              <PadKey tone="extra" disabled={!allowed} onClick={() => record({ runsBat: 0, extras: 1, extraType: 'leg_bye', wicket: null }, 'leg bye')}>
                Leg bye
              </PadKey>
              <PadKey tone="wicket" disabled={!allowed} pressed={wicketMenu} onClick={() => setWicketMenu((w) => !w)}>
                Wicket
              </PadKey>
            </div>
            {wicketMenu && (
              <div className="mt-2 grid animate-rise grid-cols-2 gap-2 rounded-xl bg-danger-soft p-2 sm:grid-cols-4" role="group" aria-label="How out">
                {WICKETS.map((w) => (
                  <button
                    key={w.type}
                    type="button"
                    onClick={() => record({ runsBat: 0, extras: 0, extraType: null, wicket: w.type }, `WICKET (${w.label.toLowerCase()})`)}
                    className="min-h-11 rounded-lg bg-surface text-sm font-semibold text-danger hover:bg-danger hover:text-white"
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            )}
            <p className="mt-3 min-h-5 text-sm text-primary" role="status">
              {lastAction}
            </p>
          </section>
        )}

        {/* Event log */}
        {scored && (
          <section aria-labelledby="log-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
            <h2 id="log-title" className="mb-3 font-display text-xl font-bold tracking-wide uppercase">
              Ball log
            </h2>
            <ol className="flex flex-col">
              {feed.balls
                .slice(-10)
                .reverse()
                .map((b) => (
                  <li key={b.seq} className="flex items-center gap-3 border-b border-border/60 py-2 last:border-0">
                    <BallChip ball={b} size="sm" />
                    <span className="w-10 shrink-0 text-xs text-muted tabular">
                      {b.overNo}.{b.ballInOver}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm">{b.commentary}</span>
                    <span className="hidden font-mono text-[11px] text-muted sm:inline">#{b.seq}</span>
                  </li>
                ))}
            </ol>
          </section>
        )}
      </div>

      <aside className="flex min-w-0 flex-col gap-5">
        {scored && (
          <Panel icon="zap" title="Simulator">
            <div className="flex flex-wrap gap-2">
              <Button disabled={!allowed} onClick={() => demoFeed.setPaused(!feed.paused)}>
                <Icon name={feed.paused ? 'play' : 'pause'} className="size-4" /> {feed.paused ? 'Resume' : 'Pause'}
              </Button>
              <Button variant="secondary" disabled={!allowed} onClick={() => demoFeed.step()}>
                <Icon name="step" className="size-4" /> One ball
              </Button>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-muted">Speed</span>
              <div role="group" aria-label="Simulator speed" className="flex rounded-lg bg-surface-2 p-0.5">
                {[1, 2, 5].map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={feed.speed === x}
                    disabled={!allowed}
                    onClick={() => demoFeed.setSpeed(x)}
                    className={cx('min-h-9 min-w-11 rounded-md px-2 text-sm font-semibold tabular', feed.speed === x ? 'bg-surface shadow-sm' : 'text-muted')}
                  >
                    {x}×
                  </button>
                ))}
              </div>
              <span className="text-xs text-muted tabular">every {(3 / feed.speed).toFixed(1)} s</span>
            </div>
          </Panel>
        )}

        {scored && (
          <Panel icon="target" title="Predictions">
            {open ? (
              <p className="text-sm">
                Over <strong>{open.overNo + 1}</strong> is open.{' '}
                <span className="text-muted">It locks when its first ball is bowled{legalThisOver < 6 ? ` (${6 - legalThisOver} balls left in this over)` : ''}.</span>
              </p>
            ) : (
              <p className="text-sm text-muted">Predictions reopen at the start of the next innings.</p>
            )}
          </Panel>
        )}

        <Panel icon="megaphone" title="Announce to fans">
          {scored ? (
            <>
              <form onSubmit={announce} className="flex flex-col gap-2">
                <label htmlFor="announce" className="sr-only">
                  Announcement
                </label>
                <textarea
                  id="announce"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={200}
                  rows={2}
                  disabled={!allowed}
                  placeholder="Shown in fan chat as a pinned-style message"
                  className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm placeholder:text-muted focus:border-primary focus:outline-none"
                />
                <Button type="submit" disabled={!allowed || !note.trim()}>
                  <Icon name="megaphone" className="size-4" /> Send announcement
                </Button>
              </form>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {TEMPLATES.map((t) => (
                  <button key={t} type="button" disabled={!allowed} onClick={() => announce(undefined, t)} className="min-h-9 rounded-full border border-border px-3 text-xs hover:border-primary hover:text-primary disabled:opacity-50">
                    {t.split(':')[0]}
                  </button>
                ))}
              </div>
              {sent.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3" aria-live="polite">
                  {sent.map((x) => (
                    <li key={x.at} className="flex items-start gap-2 text-xs">
                      <Icon name="check" className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      <span className="text-muted">{x.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-muted">Announcements need this match's live chat, which isn't in the preview.</p>
          )}
        </Panel>

        <Panel icon="flag" title="Match">
          {m.id === 'demo' ? (
            <p className="text-sm text-muted">The demo match loops forever, so it can't be ended.</p>
          ) : (
            <Button variant="danger" disabled={!allowed} onClick={() => setStatus(m.id, 'completed')}>
              <Icon name="flag" className="size-4" /> End match
            </Button>
          )}
          <Link to="/" className="mt-3 flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
            Watch as a fan <Icon name="external" className="size-3.5" />
          </Link>
        </Panel>
        <PreviewNote>Scoring and announcements go to the in-browser demo feed until the live server is connected.</PreviewNote>
      </aside>
    </div>
  )
}

function PadKey({ tone, pressed, disabled, onClick, children }: { tone: 'run' | 'four' | 'six' | 'extra' | 'wicket'; pressed?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'min-h-14 rounded-xl font-display text-2xl font-bold transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50',
        tone === 'run' && 'bg-surface-2 hover:bg-border',
        tone === 'four' && 'bg-four text-white hover:brightness-110',
        tone === 'six' && 'bg-six text-white hover:brightness-110',
        tone === 'extra' && 'bg-warning-soft text-lg text-warning hover:brightness-95',
        tone === 'wicket' && (pressed ? 'bg-danger text-lg text-white' : 'bg-danger-soft text-lg text-danger hover:brightness-95'),
      )}
    >
      {children}
    </button>
  )
}

function Panel({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold tracking-wide uppercase">
        <Icon name={icon} className="size-5 text-primary" /> {title}
      </h2>
      {children}
    </section>
  )
}

// --- Completed ---------------------------------------------------------------

function Summary({ match: m }: { match: AdminMatch }) {
  const { base } = useConsole()
  return (
    <section className="stadium-panel flex flex-col items-start gap-3 rounded-3xl p-6 text-white">
      <Icon name="flag" className="size-8 text-gold" />
      <h2 className="font-display text-3xl font-bold tracking-wide uppercase">Match completed</h2>
      <p className="text-sm text-white/70">
        Finished {relativeTime(m.startsAt)}. Its balls, predictions and chat stay stored, so fans can still replay it from any point.
      </p>
      <Link to={`${base}/matches?status=completed`} className="mt-2 flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold hover:bg-white/15">
        <Icon name="back" className="size-4" /> Completed matches
      </Link>
    </section>
  )
}
