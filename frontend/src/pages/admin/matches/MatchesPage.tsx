import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../../auth/auth-context'
import { Button } from '../../../components/ui'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { LiveDot } from '../../live/bits'
import { useControlRoomStats } from '../dashboard/demoStats'
import { Icon } from '../../../components/Icon'
import { dateTime, relativeTime } from '../time'
import { ConsoleHeader, Crest, PersonAvatar, PreviewNote, StatTile } from '../ui'
import { AddMatchDialog } from './AddMatchDialog'
import { useConsole } from '../console'
import { useMyMatches } from '../manager/useMyMatches'
import { type AdminMatch, assignManager, MANAGERS, managerById, type MatchStatus, OVERS, setStatus, setupProgress } from './store'

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
const TABS: { value: MatchStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
]
const ORDER: Record<MatchStatus, number> = { live: 0, scheduled: 1, completed: 2 }

export function MatchesPage() {
  useDocumentTitle('Matches')
  const { can } = useAuth()
  const { area, base } = useConsole()
  const { mine: matches, me } = useMyMatches()
  const managerMode = area === 'manager'
  const { stats } = useControlRoomStats()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as MatchStatus | null) ?? 'all'
  const focus = params.get('focus')
  const [query, setQuery] = useState('')
  const [managerFilter, setManagerFilter] = useState('')
  const [adding, setAdding] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const viewers = stats.fansOnline.at(-1)!.v

  const counts = {
    live: matches.filter((m) => m.status === 'live').length,
    scheduled: matches.filter((m) => m.status === 'scheduled').length,
    completed: matches.filter((m) => m.status === 'completed').length,
    unassigned: matches.filter((m) => m.status !== 'completed' && m.managerId === null).length,
  }

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return matches
      .filter((m) => status === 'all' || m.status === status)
      .filter((m) => !q || `${m.teamA} ${m.teamB} ${m.venue}`.toLowerCase().includes(q))
      .filter((m) => !managerFilter || (managerFilter === 'none' ? m.managerId === null : String(m.managerId) === managerFilter))
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.status === 'completed' ? b.startsAt.localeCompare(a.startsAt) : a.startsAt.localeCompare(b.startsAt)))
  }, [matches, status, query, managerFilter])

  // Arriving from search (?focus=id): scroll the row into view.
  const highlight = flash ?? focus
  useEffect(() => {
    if (highlight) document.getElementById(`match-${highlight}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [highlight])

  const setTab = (v: string) =>
    setParams((p) => {
      if (v === 'all') p.delete('status')
      else p.set('status', v)
      p.delete('focus')
      return p
    })

  return (
    <>
      <ConsoleHeader
        eyebrow={managerMode ? 'My matches' : 'Cricket'}
        title={managerMode ? 'My matches' : 'Matches'}
        description={managerMode ? 'The matches assigned to you. Open one to set it up or run it live.' : 'Schedule fixtures, put them live and give each one a match manager who runs it on the day.'}
        actions={
          can('match.create') && (
            <Button onClick={() => setAdding(true)}>
              <Icon name="plus" className="size-4" /> Add match
            </Button>
          )
        }
      />
      <PreviewNote>Matches are kept in this browser until the matches API is connected.</PreviewNote>

      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Live now" value={counts.live} hint={`${compact.format(viewers)} watching`} tone="live" />
        <StatTile label="Scheduled" value={counts.scheduled} hint="Upcoming fixtures" />
        {managerMode ? (
          <StatTile label="Setup to do" value={matches.filter((m) => m.status === 'scheduled' && setupProgress(m).done < setupProgress(m).total).length} hint="Matches not ready yet" />
        ) : (
          <StatTile label="Unassigned" value={counts.unassigned} hint={counts.unassigned ? 'Need a match manager' : 'Every match has a manager'} tone={counts.unassigned ? 'warning' : 'good'} />
        )}
        <StatTile label="Completed" value={counts.completed} hint="Kept for replays and stats" />
      </dl>

      {/* Filters: one row above the list. */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div role="tablist" aria-label="Match status" className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1">
          {TABS.map((t) => {
            const n = t.value === 'all' ? matches.length : counts[t.value]
            const selected = status === t.value
            return (
              <button
                key={t.value}
                role="tab"
                aria-selected={selected}
                type="button"
                onClick={() => setTab(t.value)}
                className={cx('flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm font-medium', selected ? 'bg-surface shadow-sm' : 'text-muted hover:text-text')}
              >
                {t.value === 'live' && <LiveDot className="text-ball" />}
                {t.label}
                <span className={cx('rounded-full px-1.5 text-xs tabular', selected ? 'bg-primary-soft text-primary' : 'bg-surface text-muted')}>{n}</span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-1 flex-col gap-2 sm:flex-row lg:justify-end">
          <label className="relative sm:w-72">
            <span className="sr-only">Filter matches</span>
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Team or venue"
              className="min-h-11 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-sm placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </label>
          {!managerMode && (
          <label className="sm:w-56">
            <span className="sr-only">Match manager</span>
            <select
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm focus:border-primary focus:outline-none"
            >
              <option value="">All managers</option>
              <option value="none">Unassigned</option>
              {MANAGERS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-14 text-center">
          <Icon name="matches" className="size-10 text-muted" />
          <p className="font-semibold">No matches here</p>
          <p className="text-sm text-muted">Try another filter{can('match.create') ? ', or add a new fixture.' : '.'}</p>
          {can('match.create') && (
            <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
              <Icon name="plus" className="size-4" /> Add match
            </Button>
          )}
        </div>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {rows.map((m) => (
            <MatchRow key={m.id} match={m} viewers={Math.round(viewers * m.audienceShare)} highlighted={m.id === highlight} canAssign={!managerMode && can('user.manage')} canRun={can('match.update')} base={base} />
          ))}
        </ul>
      )}

      <AddMatchDialog
        assignTo={managerMode ? (me?.id ?? null) : undefined}
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={(m) => {
          setAdding(false)
          setParams({}, { replace: true })
          setFlash(m.id)
        }}
      />
      <p role="status" className="sr-only">
        {flash ? 'Match added' : ''}
      </p>
    </>
  )
}

function MatchRow({ match: m, viewers, highlighted, canAssign, canRun, base }: { match: AdminMatch; viewers: number; highlighted: boolean; canAssign: boolean; canRun: boolean; base: string }) {
  const manager = managerById(m.managerId)
  const live = m.status === 'live'
  return (
    <li
      id={`match-${m.id}`}
      className={cx(
        'scroll-mt-24 overflow-hidden rounded-2xl border bg-surface shadow-sm transition',
        highlighted ? 'border-primary ring-4 ring-primary/20' : 'border-border',
        highlighted && 'animate-rise',
      )}
    >
      <div className={cx('flex items-center gap-2 px-4 py-2 text-xs font-semibold', live ? 'stadium-panel text-white' : 'bg-surface-2 text-muted')}>
        {live ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ball px-2 py-0.5 tracking-[0.14em] uppercase">
            <LiveDot /> Live
          </span>
        ) : (
          <span className={cx('rounded-full px-2 py-0.5 tracking-[0.14em] uppercase', m.status === 'scheduled' ? 'bg-info-soft text-info' : 'bg-surface text-muted')}>{m.status}</span>
        )}
        <span>
          {m.format} · {OVERS[m.format]} overs
        </span>
        <span className={cx('ml-auto flex items-center gap-1.5', live && 'text-white/80')}>
          {live ? (
            <>
              <Icon name="eye" className="size-3.5" /> {compact.format(viewers)} watching
            </>
          ) : (
            <>
              <Icon name="calendar" className="size-3.5" />
              <time dateTime={m.startsAt} title={dateTime.format(new Date(m.startsAt))}>
                {m.status === 'scheduled' ? `Starts ${relativeTime(m.startsAt)}` : dateTime.format(new Date(m.startsAt))}
              </time>
            </>
          )}
        </span>
      </div>

      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex -space-x-2">
            <Crest name={m.teamA} className="size-11 text-xs" />
            <Crest name={m.teamB} className="size-11 text-xs" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {m.teamA} <span className="font-normal text-muted">vs</span> {m.teamB}
            </p>
            <p className="flex items-center gap-1 truncate text-xs text-muted">
              <Icon name="pin" className="size-3.5 shrink-0" /> {m.venue}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:w-64">
          {manager ? <PersonAvatar name={manager.name} /> : <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-dashed border-warning/60 text-warning"><Icon name="warning" className="size-4" /></span>}
          {canAssign && m.status !== 'completed' ? (
            <label className="min-w-0 flex-1">
              <span className="sr-only">Match manager for {m.teamA} vs {m.teamB}</span>
              <select
                value={m.managerId ?? ''}
                onChange={(e) => assignManager(m.id, e.target.value ? Number(e.target.value) : null)}
                className={cx('min-h-10 w-full rounded-lg border bg-surface px-2.5 text-sm focus:border-primary focus:outline-none', manager ? 'border-border' : 'border-warning/60 text-warning')}
              >
                <option value="">Unassigned</option>
                {MANAGERS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="truncate text-sm">{manager?.name ?? 'Unassigned'}</span>
          )}
        </div>
      </div>

      {canRun && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5">
          <Link to={`${base}/matches/${m.id}`} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-fg hover:bg-primary-hover">
            <Icon name={m.status === 'live' ? 'live' : m.status === 'scheduled' ? 'checklist' : 'flag'} className="size-3.5" />
            {m.status === 'live' ? 'Control room' : m.status === 'scheduled' ? `Setup ${setupProgress(m).done}/${setupProgress(m).total}` : 'Summary'}
          </Link>
          {m.status === 'scheduled' && canAssign && (
            <button
              type="button"
              disabled={!manager}
              title={manager ? undefined : 'Assign a match manager first'}
              onClick={() => setStatus(m.id, 'live')}
              className="min-h-9 rounded-lg bg-ball px-3 text-xs font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Go live
            </button>
          )}
          {live && canAssign && m.id !== 'demo' && (
            <button type="button" onClick={() => setStatus(m.id, 'completed')} className="min-h-9 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-surface-2">
              End match
            </button>
          )}
          {live && (
            <Link to="/" className="flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-primary-soft">
              Watch <Icon name="external" className="size-3.5" />
            </Link>
          )}
          {m.status === 'scheduled' && !manager && canAssign && <span className="text-xs text-warning">Assign a manager to go live</span>}
          <span className="ml-auto font-mono text-[11px] text-muted">/{m.id}</span>
        </div>
      )}
    </li>
  )
}
