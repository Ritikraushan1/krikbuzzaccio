import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../../auth/auth-context'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { LiveDot } from '../../live/bits'
import { Icon } from '../../../components/Icon'
import { type AdminMatch, assignManager, MANAGERS, type Manager, useAdminMatches } from '../matches/store'
import { relativeTime } from '../time'
import { ConsoleHeader, Crest, PersonAvatar, PreviewNote, StatTile } from '../ui'

/** Above this many active matches a manager is flagged as stretched. */
const BUSY_AT = 3

export function ManagersPage() {
  useDocumentTitle('Match managers')
  const { can } = useAuth()
  const matches = useAdminMatches()
  const [params] = useSearchParams()
  const focus = Number(params.get('focus')) || null
  const canAssign = can('match.update')

  const active = matches.filter((m) => m.status !== 'completed')
  const unassigned = active.filter((m) => m.managerId === null)
  const busiest = Math.max(0, ...MANAGERS.map((mgr) => active.filter((m) => m.managerId === mgr.id).length))

  return (
    <>
      <ConsoleHeader
        eyebrow="Cricket"
        title="Match managers"
        description="The people who run a match on the day: start it, control the simulator and step in if something goes wrong."
        actions={
          can('user.manage') && (
            <Link to="/admin/users?role=match_manager" className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-2">
              <Icon name="users" className="size-4" /> Give someone the role
            </Link>
          )
        }
      />
      <PreviewNote>Managers and assignments are sample data until the users API is connected.</PreviewNote>

      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Managers" value={MANAGERS.length} hint="With the Match manager role" />
        <StatTile label="Active matches" value={active.length} hint="Live or scheduled" />
        <StatTile label="Unassigned" value={unassigned.length} hint={unassigned.length ? 'Waiting for a manager' : 'All covered'} tone={unassigned.length ? 'warning' : 'good'} />
        <StatTile label="Busiest load" value={busiest} hint={`Flagged at ${BUSY_AT}+ active`} tone={busiest >= BUSY_AT ? 'warning' : undefined} />
      </dl>

      {unassigned.length > 0 && (
        <section aria-labelledby="unassigned-title" className="mb-6 rounded-2xl border border-warning/40 bg-warning-soft/60 p-4 sm:p-5">
          <h2 id="unassigned-title" className="font-display text-xl font-bold tracking-wide text-warning uppercase">
            Needs a manager
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
            {unassigned.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-col gap-3 rounded-xl bg-surface p-3 shadow-sm sm:flex-row sm:items-center">
                <MatchLabel match={m} />
                {canAssign && <AssignSelect value={null} label={`Assign ${m.teamA} vs ${m.teamB}`} onChange={(id) => assignManager(m.id, id)} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {MANAGERS.map((mgr) => (
          <ManagerCard key={mgr.id} manager={mgr} matches={matches.filter((m) => m.managerId === mgr.id)} unassigned={unassigned} highlighted={focus === mgr.id} canAssign={canAssign} />
        ))}
      </ul>
    </>
  )
}

function ManagerCard({ manager, matches, unassigned, highlighted, canAssign }: { manager: Manager; matches: AdminMatch[]; unassigned: AdminMatch[]; highlighted: boolean; canAssign: boolean }) {
  const live = matches.filter((m) => m.status === 'live')
  const upcoming = matches.filter((m) => m.status === 'scheduled')
  const done = matches.filter((m) => m.status === 'completed')
  const load = live.length + upcoming.length
  const current = [...live, ...upcoming]

  return (
    <li className={cx('flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-sm', highlighted ? 'border-primary ring-4 ring-primary/20' : 'border-border')}>
      <div className="stadium-panel flex items-center gap-3 px-4 py-4 text-white">
        <PersonAvatar name={manager.name} className="size-12 text-base ring-2 ring-white/20" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{manager.name}</p>
          <a href={`mailto:${manager.email}`} className="flex items-center gap-1 truncate text-xs text-white/60 hover:text-white">
            <Icon name="mail" className="size-3.5" /> {manager.email}
          </a>
        </div>
        {live.length > 0 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ball px-2 py-0.5 text-[11px] font-bold tracking-wider uppercase">
            <LiveDot /> On air
          </span>
        ) : (
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/70">Off air</span>
        )}
      </div>

      <dl className="grid grid-cols-3 divide-x divide-border border-b border-border text-center">
        {[
          ['Live', live.length],
          ['Upcoming', upcoming.length],
          ['Done', done.length],
        ].map(([label, n]) => (
          <div key={label} className="py-3">
            <dt className="text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">{label}</dt>
            <dd className="font-display text-2xl font-bold tabular">{n}</dd>
          </div>
        ))}
      </dl>

      <div className="px-4 pt-3">
        <div className="mb-1 flex justify-between text-xs">
          <span className="text-muted">Workload</span>
          <span className={cx('font-semibold', load >= BUSY_AT ? 'text-warning' : 'text-muted')}>{load >= BUSY_AT ? 'Stretched' : load === 0 ? 'Free' : 'OK'}</span>
        </div>
        <div className="flex gap-1" aria-label={`${load} of ${BUSY_AT} active matches`} role="img">
          {Array.from({ length: BUSY_AT }, (_, i) => (
            <span key={i} className={cx('h-1.5 flex-1 rounded-full', i < load ? (load >= BUSY_AT ? 'bg-warning' : 'bg-primary') : 'bg-surface-2')} />
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {current.length === 0 ? (
          <p className="rounded-xl bg-surface-2 px-3 py-4 text-center text-sm text-muted">No active matches.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {current.map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-xl border border-border p-2.5">
                <MatchLabel match={m} compact />
                {canAssign && (
                  <button
                    type="button"
                    onClick={() => assignManager(m.id, null)}
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                    title="Unassign"
                  >
                    <Icon name="close" className="size-4" />
                    <span className="sr-only">
                      Unassign {manager.name} from {m.teamA} vs {m.teamB}
                    </span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {canAssign && unassigned.length > 0 && (
          <label className="mt-auto pt-2">
            <span className="mb-1 block text-xs font-medium text-muted">Assign a match</span>
            <select
              value=""
              onChange={(e) => e.target.value && assignManager(e.target.value, manager.id)}
              className="min-h-10 w-full rounded-lg border border-dashed border-primary/50 bg-primary-soft/40 px-2.5 text-sm text-primary focus:border-primary focus:outline-none"
            >
              <option value="">+ Pick an unassigned match…</option>
              {unassigned.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.teamA} vs {m.teamB} · {relativeTime(m.startsAt)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </li>
  )
}

function MatchLabel({ match: m, compact }: { match: AdminMatch; compact?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <div className="flex -space-x-2">
        <Crest name={m.teamA} className={compact ? 'size-8 text-[10px]' : 'size-9 text-[11px]'} />
        <Crest name={m.teamB} className={compact ? 'size-8 text-[10px]' : 'size-9 text-[11px]'} />
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {m.teamA} vs {m.teamB}
        </p>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          {m.status === 'live' ? (
            <span className="inline-flex items-center gap-1 font-semibold text-ball">
              <LiveDot /> Live now
            </span>
          ) : (
            <>
              {m.format} · {relativeTime(m.startsAt)}
            </>
          )}
        </p>
      </div>
    </div>
  )
}

function AssignSelect({ value, label, onChange }: { value: number | null; label: string; onChange: (id: number | null) => void }) {
  return (
    <label className="sm:w-56">
      <span className="sr-only">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        className="min-h-10 w-full rounded-lg border border-warning/60 bg-surface px-2.5 text-sm focus:border-primary focus:outline-none"
      >
        <option value="">Choose a manager…</option>
        {MANAGERS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    </label>
  )
}
