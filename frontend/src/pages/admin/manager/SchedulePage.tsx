import { useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { Icon } from '../../../components/Icon'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { LiveDot } from '../../live/bits'
import { type AdminMatch, managerById, OVERS, setupProgress } from '../matches/store'
import { ConsoleHeader, Crest, PersonAvatar, PreviewNote } from '../ui'
import { useConsole } from '../console'
import { useMyMatches } from './useMyMatches'

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'short' })
const fullDay = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })

/** Week view: a 7-day strip to pick a day, with the matches on it below. */
export function SchedulePage() {
  useDocumentTitle('Schedule')
  const { mine, oversight } = useMyMatches()
  const [start] = useState(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  })
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86_400_000)), [start])
  const [picked, setPicked] = useState<string | null>(null)

  const byDay = useMemo(() => {
    const map = new Map<string, AdminMatch[]>()
    for (const m of mine) {
      if (m.status === 'completed') continue
      // Live matches show on today even if they started yesterday.
      const d = m.status === 'live' ? start : new Date(m.startsAt)
      const k = dayKey(d)
      map.set(k, [...(map.get(k) ?? []), m].sort((a, b) => a.startsAt.localeCompare(b.startsAt)))
    }
    return map
  }, [mine, start])

  const later = mine.filter((m) => m.status === 'scheduled' && new Date(m.startsAt).getTime() >= start.getTime() + 7 * 86_400_000)

  return (
    <>
      <ConsoleHeader eyebrow="Cricket" title="Schedule" description={oversight ? 'Every live and upcoming match this week, and who runs it.' : 'Your live and upcoming matches this week.'} />
      <PreviewNote>Sample fixtures until the matches API is connected.</PreviewNote>

      <div role="tablist" aria-label="Days" className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1">
        <DayTab selected={picked === null} onClick={() => setPicked(null)} top="Week" bottom="All" count={[...byDay.values()].flat().length} />
        {days.map((d, i) => {
          const k = dayKey(d)
          return <DayTab key={k} selected={picked === k} onClick={() => setPicked(k)} top={i === 0 ? 'Today' : weekday.format(d)} bottom={String(d.getDate())} count={byDay.get(k)?.length ?? 0} />
        })}
      </div>

      <div className="flex flex-col gap-6">
        {days
          .filter((d) => picked === null || dayKey(d) === picked)
          .map((d, i) => {
            const list = byDay.get(dayKey(d)) ?? []
            if (picked === null && list.length === 0) return null
            return (
              <section key={dayKey(d)} aria-label={fullDay.format(d)}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                  {i === 0 && picked === null ? 'Today' : fullDay.format(d)}
                  <span className="h-px flex-1 bg-border" />
                </h2>
                {list.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted">No matches on this day.</p>
                ) : (
                  <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                    {list.map((m) => (
                      <ScheduleCard key={m.id} match={m} showManager={oversight} />
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        {picked === null && byDay.size === 0 && <p className="rounded-2xl border border-dashed border-border px-4 py-14 text-center text-sm text-muted">Nothing on the schedule this week.</p>}

        {picked === null && later.length > 0 && (
          <section aria-label="Later">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              Later <span className="h-px flex-1 bg-border" />
            </h2>
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
              {later.map((m) => (
                <ScheduleCard key={m.id} match={m} showManager={oversight} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}

function DayTab({ selected, onClick, top, bottom, count }: { selected: boolean; onClick: () => void; top: string; bottom: string; count: number }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cx('flex w-16 shrink-0 flex-col items-center rounded-2xl border py-2', selected ? 'border-primary bg-primary text-primary-fg shadow-md' : 'border-border bg-surface hover:border-primary/50')}
    >
      <span className={cx('text-[11px] font-semibold uppercase', selected ? 'text-primary-fg/80' : 'text-muted')}>{top}</span>
      <span className="font-display text-2xl leading-tight font-bold">{bottom}</span>
      <span className={cx('mt-0.5 flex gap-0.5')} aria-label={`${count} matches`}>
        {count === 0 ? <span className="size-1.5" /> : Array.from({ length: Math.min(count, 3) }, (_, i) => <span key={i} className={cx('size-1.5 rounded-full', selected ? 'bg-primary-fg' : 'bg-primary')} />)}
      </span>
    </button>
  )
}

function ScheduleCard({ match: m, showManager }: { match: AdminMatch; showManager: boolean }) {
  const { base } = useConsole()
  const p = setupProgress(m)
  const mgr = managerById(m.managerId)
  return (
    <li>
      <Link to={`${base}/matches/${m.id}`} className="flex gap-4 rounded-2xl border border-border bg-surface p-4 shadow-sm hover:border-primary/50">
        <div className="flex w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-surface-2 py-2 text-center">
          {m.status === 'live' ? (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-ball uppercase">
              <LiveDot /> Live
            </span>
          ) : (
            <span className="font-display text-lg leading-tight font-bold tabular">{clock.format(new Date(m.startsAt))}</span>
          )}
          <span className="text-[11px] text-muted">{m.format}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              <Crest name={m.teamA} className="size-7 text-[9px]" />
              <Crest name={m.teamB} className="size-7 text-[9px]" />
            </div>
            <p className="truncate text-sm font-semibold">
              {m.teamA} vs {m.teamB}
            </p>
          </div>
          <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted">
            <Icon name="pin" className="size-3.5 shrink-0" /> {m.venue} · {OVERS[m.format]} overs
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs">
            {showManager &&
              (mgr ? (
                <span className="flex items-center gap-1.5">
                  <PersonAvatar name={mgr.name} className="size-5 text-[9px]" /> {mgr.name}
                </span>
              ) : (
                <span className="flex items-center gap-1 font-medium text-warning">
                  <Icon name="warning" className="size-3.5" /> No manager
                </span>
              ))}
            {m.status === 'scheduled' && (
              <span className={cx('ml-auto flex items-center gap-1 font-medium', p.done === p.total ? 'text-primary' : 'text-muted')}>
                <Icon name="checklist" className="size-3.5" /> Setup {p.done}/{p.total}
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  )
}

/** /admin/control: straight into the live match's control room, or the next one to prepare. */
export function ControlRoomRedirect() {
  const { live, upcoming } = useMyMatches()
  const { base } = useConsole()
  const target = live[0] ?? upcoming[0]
  if (target) return <Navigate to={`${base}/matches/${target.id}`} replace />
  return (
    <>
      <ConsoleHeader eyebrow="Cricket" title="Control room" />
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-16 text-center">
        <Icon name="live" className="size-10 text-muted" />
        <p className="font-semibold">No match to run</p>
        <p className="text-sm text-muted">When a match is assigned to you, its control room opens here.</p>
      </div>
    </>
  )
}
