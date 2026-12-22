import type { Ball, Bucket, MatchInfo, Player } from './types'

export const isLegal = (b: Ball) => b.extraType !== 'wide' && b.extraType !== 'no_ball'
export const totalRuns = (b: Ball) => b.runsBat + b.extras

/** Legal balls → "16.2" */
export const oversText = (legalBalls: number) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`

export const runRate = (runs: number, legalBalls: number) => (legalBalls ? (runs * 6) / legalBalls : 0)

export interface BatterLine {
  player: Player
  runs: number
  balls: number
  fours: number
  sixes: number
  out: boolean
}

export interface BowlerLine {
  player: Player
  legalBalls: number
  runs: number
  wickets: number
}

export interface InningsScore {
  innings: number
  battingTeam: string
  runs: number
  wickets: number
  legalBalls: number
  /** Runs and wickets per over, index = over number. */
  overs: { runs: number; wickets: number }[]
  batters: BatterLine[]
  bowlers: BowlerLine[]
  strikerId: number | null
  nonStrikerId: number | null
  bowlerId: number | null
}

export function scoreInnings(match: MatchInfo, balls: Ball[], innings: number): InningsScore {
  const byId = new Map(match.players.map((p) => [p.id, p]))
  const batters = new Map<number, BatterLine>()
  const bowlers = new Map<number, BowlerLine>()
  const s: InningsScore = {
    innings,
    battingTeam: '',
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: [],
    batters: [],
    bowlers: [],
    strikerId: null,
    nonStrikerId: null,
    bowlerId: null,
  }

  const batter = (id: number) => {
    let line = batters.get(id)
    if (!line) batters.set(id, (line = { player: byId.get(id)!, runs: 0, balls: 0, fours: 0, sixes: 0, out: false }))
    return line
  }

  for (const b of balls) {
    if (b.innings !== innings) continue
    s.battingTeam = b.battingTeam
    const legal = isLegal(b)
    const runs = totalRuns(b)
    s.runs += runs
    if (legal) s.legalBalls++
    const over = (s.overs[b.overNo] ??= { runs: 0, wickets: 0 })
    over.runs += runs

    const bat = batter(b.batterId)
    batter(b.nonStrikerId)
    bat.runs += b.runsBat
    if (b.extraType !== 'wide') bat.balls++
    if (b.runsBat === 4) bat.fours++
    if (b.runsBat === 6) bat.sixes++

    let bowl = bowlers.get(b.bowlerId)
    if (!bowl) bowlers.set(b.bowlerId, (bowl = { player: byId.get(b.bowlerId)!, legalBalls: 0, runs: 0, wickets: 0 }))
    if (legal) bowl.legalBalls++
    // Byes and leg byes don't count against the bowler.
    bowl.runs += b.extraType === 'bye' || b.extraType === 'leg_bye' ? 0 : runs

    if (b.wicketType) {
      s.wickets++
      over.wickets++
      if (b.wicketType !== 'run_out') bowl.wickets++
      batter(b.dismissedPlayerId!).out = true
    }
    s.bowlerId = b.bowlerId
  }

  // Who faces next: start from the last ball's pair and apply the strike rules after it.
  const last = balls.findLast((b) => b.innings === innings)
  if (last) {
    let striker: number | null = last.batterId
    let nonStriker: number | null = last.nonStrikerId
    if (last.wicketType) {
      // The next batter in the order walks in at the dismissed batter's end, before facing a ball.
      const incoming = s.wickets < 10 ? match.players.find((p) => p.team === s.battingTeam && !batters.has(p.id)) : undefined
      if (incoming) batter(incoming.id)
      if (last.dismissedPlayerId === striker) striker = incoming?.id ?? null
      else nonStriker = incoming?.id ?? null
    } else if ((last.runsBat + (last.extraType === 'bye' || last.extraType === 'leg_bye' ? last.extras : 0)) % 2 === 1) {
      ;[striker, nonStriker] = [nonStriker, striker]
    }
    // Ends change at the end of every over.
    if (isLegal(last) && last.ballInOver === 6) [striker, nonStriker] = [nonStriker, striker]
    s.strikerId = striker
    s.nonStrikerId = nonStriker
  }
  s.batters = [...batters.values()]
  s.bowlers = [...bowlers.values()]
  return s
}

/** Balls of the over currently being bowled (or the one just finished). */
export function currentOverBalls(balls: Ball[]): Ball[] {
  const last = balls.at(-1)
  if (!last) return []
  return balls.filter((b) => b.innings === last.innings && b.overNo === last.overNo)
}

export function bucketFor(runs: number): Bucket {
  return runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+'
}

const BUCKETS: Bucket[] = ['0-5', '6-10', '11+']

/** 10 for the right bucket, 3 for the one next to it, else 0. */
export function predictionPoints(picked: Bucket, runs: number): number {
  const diff = Math.abs(BUCKETS.indexOf(picked) - BUCKETS.indexOf(bucketFor(runs)))
  return diff === 0 ? 10 : diff === 1 ? 3 : 0
}

/** Short label for a ball chip: "•", "4", "W", "1wd" ... */
export function ballLabel(b: Ball): string {
  if (b.wicketType) return 'W'
  if (b.extraType === 'wide') return b.extras > 1 ? `${b.extras}wd` : 'wd'
  if (b.extraType === 'no_ball') return b.runsBat ? `${b.runsBat}nb` : 'nb'
  if (b.extraType === 'bye') return `${b.extras}b`
  if (b.extraType === 'leg_bye') return `${b.extras}lb`
  return b.runsBat === 0 ? '•' : String(b.runsBat)
}

export type BallTone = 'dot' | 'run' | 'four' | 'six' | 'wicket' | 'extra'

export function ballTone(b: Ball): BallTone {
  if (b.wicketType) return 'wicket'
  if (b.extraType) return 'extra'
  if (b.runsBat === 6) return 'six'
  if (b.runsBat === 4) return 'four'
  return b.runsBat === 0 ? 'dot' : 'run'
}
