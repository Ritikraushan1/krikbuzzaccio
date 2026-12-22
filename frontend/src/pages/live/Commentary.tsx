import { useMemo, useState } from 'react'
import { Button } from '../../components/ui'
import { totalRuns } from '../../live/score'
import type { Ball, MatchInfo } from '../../live/types'
import { BallChip, Panel } from './bits'
import { cx } from '../../lib/cx'

const PAGE = 4 // overs per "show more"

interface OverGroup {
  key: string
  innings: number
  overNo: number
  bowler: string
  battingTeam: string
  balls: Ball[]
}

/** Ball-by-ball feed, newest first, grouped into overs. */
export function Commentary({ match, balls }: { match: MatchInfo; balls: Ball[] }) {
  const [shown, setShown] = useState(PAGE)
  const [firstSeq] = useState(() => balls.at(-1)?.seq ?? 0)
  const names = useMemo(() => new Map(match.players.map((p) => [p.id, p.name])), [match])

  const groups = useMemo(() => {
    const out: OverGroup[] = []
    for (const b of balls) {
      const key = `${b.innings}:${b.overNo}`
      let g = out.at(-1)
      if (g?.key !== key) out.push((g = { key, innings: b.innings, overNo: b.overNo, bowler: names.get(b.bowlerId) ?? '', battingTeam: b.battingTeam, balls: [] }))
      g.balls.push(b)
    }
    return out.reverse()
  }, [balls, names])

  return (
    <Panel id="commentary" eyebrow="Ball by ball" title="Commentary">
      {groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">The first ball is on its way.</p>
      ) : (
        <ol className="flex flex-col gap-5">
          {groups.slice(0, shown).map((g, gi) => {
            const runs = g.balls.reduce((s, b) => s + totalRuns(b), 0)
            const wkts = g.balls.filter((b) => b.wicketType).length
            const inningsBreak = gi > 0 && groups[gi - 1].innings !== g.innings
            return (
              <li key={g.key}>
                {inningsBreak && (
                  <p className="mb-5 flex items-center gap-3 text-xs font-semibold tracking-[0.14em] text-muted uppercase">
                    <span className="h-px flex-1 bg-border" /> End of {g.battingTeam} innings <span className="h-px flex-1 bg-border" />
                  </p>
                )}
                <div className="-mx-1 mb-2 flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                  <p className="font-display text-base font-bold tracking-wide uppercase">
                    Over {g.overNo + 1} <span className="font-sans text-xs font-normal tracking-normal text-muted normal-case">· {g.bowler} to {g.battingTeam}</span>
                  </p>
                  <p className="shrink-0 font-display text-base font-bold tabular">
                    {runs} run{runs === 1 ? '' : 's'}
                    {wkts > 0 && <span className="text-ball"> · {wkts}W</span>}
                  </p>
                </div>
                <ol className="flex flex-col">
                  {[...g.balls].reverse().map((b) => (
                    <BallRow key={b.seq} ball={b} isNew={b.seq > firstSeq} />
                  ))}
                </ol>
              </li>
            )
          })}
        </ol>
      )}
      {groups.length > shown && (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" size="sm" onClick={() => setShown((s) => s + PAGE)}>
            Show earlier overs
          </Button>
        </div>
      )}
    </Panel>
  )
}

function BallRow({ ball, isNew }: { ball: Ball; isNew: boolean }) {
  const big = ball.wicketType || ball.runsBat >= 4
  return (
    <li className={cx('flex gap-3 border-b border-border/60 py-2.5 last:border-0', isNew && 'animate-rise')}>
      <div className="flex w-10 shrink-0 flex-col items-center gap-1">
        <BallChip ball={ball} />
        <span className="text-[11px] text-muted tabular">
          {ball.overNo}.{ball.ballInOver}
        </span>
      </div>
      <p className={cx('min-w-0 pt-1 text-sm leading-relaxed', big && 'font-semibold')}>{ball.commentary}</p>
    </li>
  )
}
