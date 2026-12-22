import type { LeaderRow } from '../../live/types'
import { Avatar, Panel } from './bits'
import { cx } from '../../lib/cx'

const MEDALS = ['bg-gold text-stadium', 'bg-slate-300 text-slate-800', 'bg-amber-700 text-white']

export function Leaderboard({ rows }: { rows: LeaderRow[] }) {
  const top = rows.slice(0, 5)
  const meIndex = rows.findIndex((r) => r.mine)
  const showMe = meIndex >= 5

  return (
    <Panel id="leaderboard" eyebrow="Prediction league" title="Leaderboard">
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No predictions scored yet. Be the first on the board.</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {top.map((r, i) => (
            <Row key={r.user} row={r} rank={i + 1} />
          ))}
          {showMe && (
            <>
              <li aria-hidden="true" className="py-0.5 text-center text-muted">⋯</li>
              <Row row={rows[meIndex]} rank={meIndex + 1} />
            </>
          )}
        </ol>
      )}
    </Panel>
  )
}

function Row({ row, rank }: { row: LeaderRow; rank: number }) {
  return (
    <li className={cx('flex items-center gap-3 rounded-xl px-2 py-1.5', row.mine && 'bg-primary-soft ring-1 ring-primary/30')}>
      <span className={cx('grid size-7 shrink-0 place-items-center rounded-full font-display text-sm font-bold tabular', MEDALS[rank - 1] ?? 'text-muted')}>
        {rank}
      </span>
      <Avatar name={row.user} mine={row.mine} />
      <span className={cx('min-w-0 flex-1 truncate text-sm', row.mine ? 'font-semibold text-primary' : 'font-medium')}>{row.user}</span>
      <span className="font-display text-lg font-bold tabular">
        {row.points}
        <span className="ml-0.5 text-xs font-medium text-muted">pts</span>
      </span>
    </li>
  )
}
