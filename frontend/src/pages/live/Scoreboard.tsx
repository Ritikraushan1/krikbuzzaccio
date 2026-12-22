import { forwardRef, useState } from 'react'
import { ballTone, type InningsScore, oversText } from '../../live/score'
import type { MatchInfo, Team } from '../../live/types'
import { type MatchView, oversOf, scoreText } from '../../live/view'
import { BallChip, LiveDot, TeamCrest } from './bits'
import { cx } from '../../lib/cx'

const BANNER: Record<string, { text: string; className: string }> = {
  six: { text: 'SIX!', className: 'bg-six' },
  four: { text: 'FOUR!', className: 'bg-four' },
  wicket: { text: 'WICKET!', className: 'bg-ball' },
}

/** Floodlit broadcast scorebug: both teams, the chase equation, the batters, the bowler and this over. */
export const Scoreboard = forwardRef<HTMLElement, { match: MatchInfo; view: MatchView }>(function Scoreboard({ match, view }, ref) {
  // Balls that were already on screen when the page opened don't get the big-moment banner.
  const [firstSeq] = useState(view.last.seq)
  const live = view.last.seq > firstSeq
  const banner = live ? BANNER[ballTone(view.last)] : undefined
  const [teamA, teamB] = match.teams
  const chasing = view.second !== null
  const striker = view.current.batters.find((b) => b.player.id === view.current.strikerId)
  const nonStriker = view.current.batters.find((b) => b.player.id === view.current.nonStrikerId)
  const bowler = view.current.bowlers.find((b) => b.player.id === view.current.bowlerId)
  const progress = view.target ? Math.min(100, ((view.second?.runs ?? 0) / view.target) * 100) : (view.current.legalBalls / (match.oversPerInnings * 6)) * 100

  return (
    <section ref={ref} aria-labelledby="scoreboard-title" className="stadium-panel relative isolate overflow-hidden rounded-3xl text-white shadow-xl ring-1 ring-white/10">
      {/* Big-moment banner, re-keyed per ball so the animation replays. */}
      {banner && (
        <div key={view.last.seq} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center">
          <span className={cx('animate-sweep px-10 py-2 font-display text-5xl font-extrabold tracking-wider italic shadow-2xl sm:text-7xl', banner.className)}>
            {banner.text}
          </span>
        </div>
      )}

      {/* Top strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/10 px-4 py-3 sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full bg-ball px-2.5 py-1 text-[11px] font-bold tracking-[0.16em] uppercase">
          <LiveDot /> Live
        </span>
        <h1 id="scoreboard-title" className="font-display text-lg font-semibold tracking-wide uppercase sm:text-xl">
          {match.title}
        </h1>
        <span className="text-xs text-white/60">
          T20 · Game {view.gameNo} · {chasing ? '2nd' : '1st'} innings
        </span>
        <span className="ml-auto hidden text-xs text-white/60 md:inline">{match.venue}</span>
      </div>

      <div className="grid gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10">
        {/* Teams */}
        <div className="flex flex-col gap-4">
          <TeamRow team={teamA} score={view.first.battingTeam === teamA.name ? view.first : view.second} batting={view.battingTeam === teamA} oversPerInnings={match.oversPerInnings} />
          <TeamRow team={teamB} score={view.first.battingTeam === teamB.name ? view.first : view.second} batting={view.battingTeam === teamB} oversPerInnings={match.oversPerInnings} />
        </div>

        {/* Equation + rates */}
        <div className="flex flex-col justify-center gap-4">
          <p className="font-display text-2xl leading-tight font-semibold tracking-wide sm:text-3xl">
            {view.need !== null ? (
              view.need === 0 ? (
                <span className="text-gold">{view.battingTeam.short} have won it!</span>
              ) : (
                <>
                  {view.battingTeam.short} need <span className="text-gold">{view.need}</span> from <span className="text-gold">{view.ballsLeft}</span> balls
                </>
              )
            ) : (
              <>
                {view.battingTeam.short} batting · <span className="text-gold">{view.ballsLeft}</span> balls left
              </>
            )}
          </p>
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={view.target ? 'Chase progress' : 'Innings progress'} aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-gradient-to-r from-gold to-ball transition-[width] duration-700" style={{ width: `${progress}%` }} />
            </div>
            {view.target && <p className="mt-1.5 text-xs text-white/60">Target {view.target}</p>}
          </div>
          <dl className="grid grid-cols-3 gap-2">
            <Stat label="Run rate" value={view.crr.toFixed(2)} />
            <Stat label={view.rrr !== null ? 'Required' : 'Projected'} value={view.rrr !== null ? view.rrr.toFixed(2) : String(Math.round(view.crr * match.oversPerInnings))} accent={view.rrr !== null && view.rrr > view.crr} />
            <Stat label="Last 5 ov" value={String(view.lastFive)} />
          </dl>
          {view.previousResult && <p className="text-xs text-white/50">Last game: {view.previousResult}</p>}
        </div>
      </div>

      {/* Players + this over */}
      <div className="grid gap-px border-t border-white/10 bg-white/10 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_minmax(0,1.4fr)]">
        {striker && <PlayerCell role="On strike" name={striker.player.name} stat={`${striker.runs}`} sub={`(${striker.balls})`} highlight />}
        {nonStriker && <PlayerCell role="Non-striker" name={nonStriker.player.name} stat={`${nonStriker.runs}`} sub={`(${nonStriker.balls})`} />}
        {bowler && <PlayerCell role="Bowling" name={bowler.player.name} stat={`${bowler.wickets}-${bowler.runs}`} sub={`(${oversText(bowler.legalBalls)})`} />}
        <div className="stadium-panel flex min-w-0 flex-col gap-2 px-4 py-3 sm:px-6">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-white/60 uppercase">This over · {view.last.overNo + 1}</p>
          <ol className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" aria-label="Balls this over">
            {view.thisOver.map((b) => (
              <li key={b.seq}>
                <BallChip ball={b} onDark animate={b.seq > firstSeq} />
              </li>
            ))}
            {Array.from({ length: Math.max(0, 6 - view.thisOver.filter((b) => !b.extraType || b.extraType === 'bye' || b.extraType === 'leg_bye').length) }, (_, i) => (
              <li key={`slot-${i}`} aria-hidden="true" className="size-8 shrink-0 rounded-full border border-dashed border-white/20" />
            ))}
          </ol>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {`${view.battingTeam.name} ${scoreText(view.current)} after ${oversOf(view.current)} overs. ${view.last.commentary}`}
      </p>
    </section>
  )
})

function TeamRow({ team, score, batting, oversPerInnings }: { team: Team; score: InningsScore | null; batting: boolean; oversPerInnings: number }) {
  return (
    <div className={cx('flex items-center gap-3 sm:gap-4', !batting && 'opacity-60')}>
      <TeamCrest team={team} size={batting ? 'lg' : 'md'} />
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-white/70 uppercase">
          {team.name}
          {batting && <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] tracking-wider text-gold">Batting</span>}
        </p>
        {score ? (
          <p className="flex items-baseline gap-2 font-display leading-none font-bold tabular">
            <span key={batting ? score.runs : undefined} className={cx(batting ? 'animate-flash text-5xl sm:text-7xl' : 'text-3xl sm:text-4xl')}>
              {scoreText(score)}
            </span>
            <span className={cx('font-semibold text-white/60', batting ? 'text-lg sm:text-2xl' : 'text-base')}>
              ({score.legalBalls === oversPerInnings * 6 ? oversPerInnings : oversOf(score)})
            </span>
          </p>
        ) : (
          <p className="font-display text-2xl font-semibold text-white/50">Yet to bat</p>
        )}
      </div>
    </div>
  )
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl bg-white/6 px-3 py-2 ring-1 ring-white/10">
      <dt className="text-[10px] font-semibold tracking-[0.14em] text-white/55 uppercase">{label}</dt>
      <dd className={cx('font-display text-2xl font-bold tabular', accent && 'text-gold')}>{value}</dd>
    </div>
  )
}

function PlayerCell({ role, name, stat, sub, highlight }: { role: string; name: string; stat: string; sub: string; highlight?: boolean }) {
  return (
    <div className="stadium-panel flex min-w-0 items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-white/60 uppercase">
          {highlight && <span className="mr-1 text-gold" aria-hidden="true">●</span>}
          {role}
        </p>
        <p className="truncate font-medium">{name}</p>
      </div>
      <p className="shrink-0 font-display text-2xl font-bold tabular">
        {stat}
        <span className="ml-1 text-sm font-semibold text-white/60">{sub}</span>
      </p>
    </div>
  )
}
