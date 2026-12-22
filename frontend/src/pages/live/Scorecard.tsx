import { type ReactNode, useState } from 'react'
import { oversText } from '../../live/score'
import type { MatchView } from '../../live/view'
import { Panel } from './bits'
import { cx } from '../../lib/cx'

export function Scorecard({ view }: { view: MatchView }) {
  const innings = view.second ? [view.first, view.second] : [view.first]
  const [picked, setPicked] = useState<number | null>(null)
  // Follow the live innings unless the fan picked one.
  const s = innings.find((i) => i.innings === picked) ?? view.current

  return (
    <Panel
      id="scorecard"
      eyebrow="Full card"
      title="Scorecard"
      action={
        innings.length > 1 && (
          <div className="flex rounded-lg bg-surface-2 p-1" role="group" aria-label="Innings">
            {innings.map((i) => (
              <button
                key={i.innings}
                type="button"
                aria-pressed={i === s}
                onClick={() => setPicked(i.innings)}
                className={cx('min-h-9 rounded-md px-3 text-sm font-medium', i === s ? 'bg-surface shadow-sm' : 'text-muted hover:text-text')}
              >
                {i.battingTeam}
              </button>
            ))}
          </div>
        )
      }
    >
      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <table className="w-full min-w-[30rem] text-sm tabular">
          <caption className="sr-only">{s.battingTeam} batting</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted uppercase">
              <th scope="col" className="py-2 pl-4 font-semibold sm:pl-0">Batter</th>
              <Th>R</Th>
              <Th>B</Th>
              <Th>4s</Th>
              <Th>6s</Th>
              <Th last>SR</Th>
            </tr>
          </thead>
          <tbody>
            {s.batters.map((b) => {
              const atCrease = !b.out && (b.player.id === s.strikerId || b.player.id === s.nonStrikerId) && s === view.current
              return (
                <tr key={b.player.id} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="py-2.5 pl-4 text-left font-medium sm:pl-0">
                    <span className={cx(b.out && 'text-muted')}>{b.player.name}</span>
                    {atCrease && <span className="ml-1.5 text-xs font-semibold text-primary">{b.player.id === s.strikerId ? 'batting*' : 'batting'}</span>}
                    {b.out && <span className="ml-1.5 text-xs text-ball">out</span>}
                  </th>
                  <Td strong>{b.runs}</Td>
                  <Td>{b.balls}</Td>
                  <Td>{b.fours}</Td>
                  <Td>{b.sixes}</Td>
                  <Td last>{b.balls ? ((b.runs / b.balls) * 100).toFixed(1) : '—'}</Td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <table className="mt-5 w-full min-w-[30rem] text-sm tabular">
          <caption className="sr-only">Bowling</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted uppercase">
              <th scope="col" className="py-2 pl-4 font-semibold sm:pl-0">Bowler</th>
              <Th>O</Th>
              <Th>R</Th>
              <Th>W</Th>
              <Th last>Econ</Th>
            </tr>
          </thead>
          <tbody>
            {s.bowlers.map((b) => (
              <tr key={b.player.id} className="border-b border-border/60 last:border-0">
                <th scope="row" className="py-2.5 pl-4 text-left font-medium sm:pl-0">
                  {b.player.name}
                </th>
                <Td>{oversText(b.legalBalls)}</Td>
                <Td>{b.runs}</Td>
                <Td strong>{b.wickets}</Td>
                <Td last>{b.legalBalls ? ((b.runs * 6) / b.legalBalls).toFixed(2) : '—'}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">
        Total <span className="font-semibold text-text">{s.runs}/{s.wickets}</span> in {oversText(s.legalBalls)} overs
      </p>
    </Panel>
  )
}

const Th = ({ children, last }: { children: string; last?: boolean }) => (
  <th scope="col" className={cx('py-2 text-right font-semibold', last ? 'pr-4 sm:pr-0' : 'w-12')}>
    {children}
  </th>
)

const Td = ({ children, strong, last }: { children: ReactNode; strong?: boolean; last?: boolean }) => (
  <td className={cx('py-2.5 text-right', strong && 'font-semibold', last && 'pr-4 sm:pr-0')}>{children}</td>
)
