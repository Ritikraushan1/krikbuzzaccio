import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import { demoFeed, FeedError, type FeedSnapshot, overKey } from '../../live/demoFeed'
import { isLegal, totalRuns } from '../../live/score'
import type { Bucket } from '../../live/types'
import type { MatchView } from '../../live/view'
import { Panel } from './bits'
import { cx } from '../../lib/cx'

const BUCKETS: { value: Bucket; label: string; hint: string }[] = [
  { value: '0-5', label: '0–5', hint: 'Tight over' },
  { value: '6-10', label: '6–10', hint: 'Par' },
  { value: '11+', label: '11+', hint: 'Big over' },
]

export function PredictCard({ view, feed }: { view: MatchView; feed: FeedSnapshot }) {
  const { status } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const open = demoFeed.openOver()
  const openKey = open && overKey(open.innings, open.overNo)
  const mine = openKey ? feed.predictions[openKey] : undefined

  // Right after an innings ends, `thisOver` is still the old innings' last over: it's not in play any more.
  const sameInnings = !open || open.innings === view.last.innings
  const legalThisOver = sameInnings ? view.thisOver.filter(isLegal).length : 6
  // The over in progress, if the fan predicted it.
  const live = legalThisOver < 6 ? feed.predictions[overKey(view.last.innings, view.last.overNo)] : undefined
  const liveRuns = view.thisOver.reduce((s, b) => s + totalRuns(b), 0)
  const lastScored = Object.entries(feed.predictions).findLast(([, p]) => p.points !== null)
  const ballsToLock = 6 - legalThisOver

  const choose = (bucket: Bucket) => {
    if (!open) return
    setError(null)
    try {
      demoFeed.predict(open.innings, open.overNo, bucket)
    } catch (err) {
      setError(err instanceof FeedError ? err.message : 'Could not save your prediction.')
    }
  }

  return (
    <Panel
      id="predict"
      eyebrow="Predict & win"
      title={open ? `Over ${open.overNo + 1}` : 'Predictions'}
      action={
        open &&
        !mine && (
          <span className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning tabular">
            {ballsToLock === 0 ? 'Locks next ball' : `Locks in ${ballsToLock} ball${ballsToLock === 1 ? '' : 's'}`}
          </span>
        )
      }
      className="relative overflow-hidden"
    >
      <p className="mb-3 text-sm text-muted">How many runs will the next over go for? 10 points for the right bucket, 3 for the one next to it.</p>

      {!open ? (
        <p className="rounded-xl bg-surface-2 px-3 py-4 text-center text-sm text-muted">Predictions open again at the start of the next innings.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={`Runs in over ${open.overNo + 1}`}>
          {BUCKETS.map((b) => {
            const picked = mine?.bucket === b.value
            const disabled = status !== 'authenticated' || !!mine
            return (
              <button
                key={b.value}
                type="button"
                aria-pressed={picked}
                disabled={disabled}
                onClick={() => choose(b.value)}
                className={cx(
                  'group flex min-h-20 flex-col items-center justify-center rounded-xl border-2 px-2 py-3 transition-all',
                  picked ? 'border-primary bg-primary text-primary-fg shadow-lg' : 'border-border bg-surface-2',
                  !disabled && 'hover:-translate-y-0.5 hover:border-primary hover:shadow-md',
                  disabled && !picked && 'opacity-60',
                )}
              >
                <span className="font-display text-3xl leading-none font-bold tabular">{b.label}</span>
                <span className={cx('mt-1 text-[11px] font-medium', picked ? 'text-primary-fg/80' : 'text-muted')}>{picked ? 'Locked in' : b.hint}</span>
              </button>
            )
          })}
        </div>
      )}

      {status !== 'authenticated' && (
        <p className="mt-3 text-sm">
          <Link to="/login" className="font-semibold text-primary underline-offset-2 hover:underline">
            Log in
          </Link>{' '}
          to predict and climb the leaderboard.
        </p>
      )}

      <div aria-live="polite" className="mt-3 flex flex-col gap-2 text-sm empty:hidden">
        {error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{error}</p>}
        {live && (
          <p className="rounded-lg bg-info-soft px-3 py-2 text-info">
            Over {view.last.overNo + 1} in play: <strong className="tabular">{liveRuns}</strong> so far, you picked <strong>{live.bucket}</strong>.
          </p>
        )}
        {lastScored && (
          <p className={cx('rounded-lg px-3 py-2', lastScored[1].points ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-muted')}>
            Over {Number(lastScored[0].split(':')[1]) + 1}: you picked {lastScored[1].bucket},{' '}
            <strong>{lastScored[1].void ? 'the innings ended before that over, so no points' : lastScored[1].points ? `+${lastScored[1].points} points` : 'no points this time'}</strong>.
          </p>
        )}
      </div>
    </Panel>
  )
}
