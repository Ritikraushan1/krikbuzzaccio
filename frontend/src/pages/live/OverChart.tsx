import type { MatchInfo } from '../../live/types'
import type { MatchView } from '../../live/view'
import { Panel } from './bits'

const W = 640
const H = 240
const PAD = { top: 16, right: 8, bottom: 28, left: 28 }

/** Manhattan: runs per over for the batting side, with the other innings ghosted behind for comparison. */
export function OverChart({ match, view }: { match: MatchInfo; view: MatchView }) {
  const n = match.oversPerInnings
  const ghost = view.second ? view.first : null
  const main = view.current
  const mainTeam = view.battingTeam
  const ghostTeam = view.bowlingTeam
  const max = Math.max(12, ...main.overs.map((o) => o?.runs ?? 0), ...(ghost?.overs.map((o) => o?.runs ?? 0) ?? []))
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const slot = plotW / n
  const y = (runs: number) => PAD.top + plotH - (runs / max) * plotH
  const ticks = [0, Math.round(max / 2), max]
  const best = main.overs.reduce((b, o, i) => ((o?.runs ?? -1) > (main.overs[b]?.runs ?? -1) ? i : b), 0)

  const summary = `Runs per over for ${mainTeam.name}: ${main.overs.map((o, i) => `over ${i + 1} ${o?.runs ?? 0}`).join(', ')}.`

  return (
    <Panel
      id="overs"
      eyebrow="Over by over"
      title="Manhattan"
      action={
        <ul className="flex flex-wrap justify-end gap-x-3 gap-y-1 text-xs text-muted">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: mainTeam.color }} aria-hidden="true" /> {mainTeam.short}
          </li>
          {ghost && (
            <li className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm border border-dashed border-muted" aria-hidden="true" /> {ghostTeam.short}
            </li>
          )}
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-ball" aria-hidden="true" /> Wicket
          </li>
        </ul>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={summary}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeDasharray={t ? '3 4' : undefined} />
            <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" className="fill-muted text-[11px] tabular">
              {t}
            </text>
          </g>
        ))}
        {Array.from({ length: n }, (_, i) => {
          const x = PAD.left + i * slot
          const o = main.overs[i]
          const g = ghost?.overs[i]
          const bw = slot * 0.62
          return (
            <g key={i}>
              {g && (
                <rect x={x + (slot - bw) / 2 - 3} y={y(g.runs)} width={bw} height={y(0) - y(g.runs)} rx={3} fill="none" className="stroke-muted/50" strokeDasharray="3 3" />
              )}
              {o && (
                <rect
                  x={x + (slot - bw) / 2}
                  y={y(o.runs)}
                  width={bw}
                  height={Math.max(1, y(0) - y(o.runs))}
                  rx={3}
                  fill={mainTeam.color}
                  opacity={i === best ? 1 : 0.78}
                  className="transition-all duration-500"
                />
              )}
              {o &&
                Array.from({ length: o.wickets }, (_, w) => (
                  <circle key={w} cx={x + slot / 2} cy={y(o.runs) - 7 - w * 11} r={4.5} className="fill-ball stroke-surface" strokeWidth={1.5} />
                ))}
              {(i % 2 === 1 || n <= 10) && (
                <text x={x + slot / 2} y={H - 8} textAnchor="middle" className="fill-muted text-[11px] tabular">
                  {i + 1}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </Panel>
  )
}
