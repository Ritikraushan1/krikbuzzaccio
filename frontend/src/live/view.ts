import { currentOverBalls, type InningsScore, oversText, runRate, scoreInnings } from './score'
import type { Ball, MatchInfo, Team } from './types'

export interface MatchView {
  last: Ball
  /** The two innings of the current game (the demo loops, so innings 3 starts game 2). */
  first: InningsScore
  second: InningsScore | null
  current: InningsScore
  battingTeam: Team
  bowlingTeam: Team
  target: number | null
  need: number | null
  ballsLeft: number
  crr: number
  rrr: number | null
  thisOver: Ball[]
  /** Runs in the last 5 completed-or-current overs. */
  lastFive: number
  gameNo: number
  previousResult: string | null
}

const teamOf = (match: MatchInfo, name: string) => match.teams.find((t) => t.name === name) ?? match.teams[0]

function result(first: InningsScore, second: InningsScore): string {
  if (second.runs > first.runs) return `${second.battingTeam} won by ${10 - second.wickets} wickets`
  if (second.runs === first.runs) return 'Match tied'
  return `${first.battingTeam} won by ${first.runs - second.runs} runs`
}

export function buildView(match: MatchInfo, balls: Ball[], target: number | null): MatchView | null {
  const last = balls.at(-1)
  if (!last) return null
  const innings = last.innings
  const base = innings % 2 === 1 ? innings : innings - 1
  const first = scoreInnings(match, balls, base)
  const second = innings % 2 === 0 ? scoreInnings(match, balls, innings) : null
  const current = second ?? first
  const battingTeam = teamOf(match, current.battingTeam)
  const bowlingTeam = match.teams.find((t) => t !== battingTeam)!
  const ballsLeft = match.oversPerInnings * 6 - current.legalBalls
  const need = second && target ? Math.max(target - second.runs, 0) : null

  let previousResult: string | null = null
  if (base >= 3 && balls.some((b) => b.innings === base - 2)) {
    previousResult = result(scoreInnings(match, balls, base - 2), scoreInnings(match, balls, base - 1))
  }

  const overIdx = Math.floor(current.legalBalls / 6)
  return {
    last,
    first,
    second,
    current,
    battingTeam,
    bowlingTeam,
    target: second ? target : null,
    need,
    ballsLeft,
    crr: runRate(current.runs, current.legalBalls),
    rrr: need !== null && ballsLeft > 0 ? runRate(need, ballsLeft) : null,
    thisOver: currentOverBalls(balls),
    lastFive: current.overs.slice(Math.max(0, overIdx - 4), overIdx + 1).reduce((s, o) => s + (o?.runs ?? 0), 0),
    gameNo: (base + 1) / 2,
    previousResult,
  }
}

export const scoreText = (s: InningsScore) => `${s.runs}/${s.wickets}`
export const oversOf = (s: InningsScore) => oversText(s.legalBalls)
