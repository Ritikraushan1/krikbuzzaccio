// In-browser stand-in for the live server until /api/matches and /ws exist.
// It follows the same rules the backend will enforce (seq numbers, over locking,
// 5 chat messages per 10 s, abuse blocked), so the UI is built against real behaviour.

import { isLegal, predictionPoints } from './score'
import type { Ball, Bucket, ChatMessage, ExtraType, LeaderRow, MatchInfo, Player, WicketType } from './types'

const BALL_INTERVAL_MS = 3000

const squad = (team: string, firstId: number, names: string[]): Player[] =>
  names.map((name, i) => ({ id: firstId + i, team, name, position: i + 1 }))

export const DEMO_MATCH: MatchInfo = {
  id: 'demo',
  title: 'India vs Australia',
  venue: 'Wankhede Stadium, Mumbai',
  oversPerInnings: 20,
  teams: [
    { name: 'India', short: 'IND', color: '#1d6fe0' },
    { name: 'Australia', short: 'AUS', color: '#f2b705' },
  ],
  players: [
    ...squad('India', 1, ['Rohit Sharma', 'Shubman Gill', 'Virat Kohli', 'Suryakumar Yadav', 'Rishabh Pant', 'Hardik Pandya', 'Ravindra Jadeja', 'Axar Patel', 'Kuldeep Yadav', 'Jasprit Bumrah', 'Mohammed Siraj']),
    ...squad('Australia', 12, ['Travis Head', 'David Warner', 'Mitchell Marsh', 'Steve Smith', 'Glenn Maxwell', 'Marcus Stoinis', 'Matthew Wade', 'Pat Cummins', 'Mitchell Starc', 'Adam Zampa', 'Josh Hazlewood']),
  ],
}

const DEMO_FANS = ['Aarav', 'Priya', 'Kabir', 'Meera', 'Rohan', 'Ananya', 'Ishaan', 'Zoya', 'Vikram']
const FAN_LINES = {
  six: ['THAT IS HUGE 🚀', 'Out of the stadium!', 'Into the second tier 😱', 'What a hit!!'],
  four: ['Pure timing 🔥', 'Shot!', 'Ran away to the rope', 'Classy'],
  wicket: ['GONE! 🎯', 'Big wicket this', 'Game on now', 'Never a single there 🙈'],
  dot: ['Tight bowling', 'Pressure building…', 'Squeeze is on'],
}
const BLOCKED_WORDS = ['idiot', 'stupid', 'moron', 'loser', 'hate you', 'kill']

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]

function weighted<T>(options: [T, number][]): T {
  let r = Math.random() * options.reduce((sum, [, w]) => sum + w, 0)
  for (const [value, w] of options) if ((r -= w) <= 0) return value
  return options[0][0]
}

export type Outcome = { runsBat: number; extras: number; extraType: ExtraType | null; wicket: WicketType | null }

const outcome = (): Outcome =>
  weighted<Outcome>([
    [{ runsBat: 0, extras: 0, extraType: null, wicket: null }, 34],
    [{ runsBat: 1, extras: 0, extraType: null, wicket: null }, 30],
    [{ runsBat: 2, extras: 0, extraType: null, wicket: null }, 8],
    [{ runsBat: 3, extras: 0, extraType: null, wicket: null }, 1],
    [{ runsBat: 4, extras: 0, extraType: null, wicket: null }, 11],
    [{ runsBat: 6, extras: 0, extraType: null, wicket: null }, 5],
    [{ runsBat: 0, extras: 1, extraType: 'wide', wicket: null }, 4],
    [{ runsBat: 0, extras: 1, extraType: 'no_ball', wicket: null }, 1],
    [{ runsBat: 0, extras: 1, extraType: 'leg_bye', wicket: null }, 2],
    [{ runsBat: 0, extras: 0, extraType: null, wicket: 'bowled' }, 1.2],
    [{ runsBat: 0, extras: 0, extraType: null, wicket: 'caught' }, 2.6],
    [{ runsBat: 0, extras: 0, extraType: null, wicket: 'lbw' }, 0.8],
    [{ runsBat: 0, extras: 0, extraType: null, wicket: 'run_out' }, 0.4],
  ])

const surname = (p: Player) => p.name.split(' ').at(-1)!

/** Deterministic one-liner from the ball data only — the same fallback the server uses when the LLM is slow. */
function commentaryFor(o: Outcome, batter: Player, bowler: Player): string {
  const bat = surname(batter)
  const bowl = surname(bowler)
  if (o.wicket === 'bowled') return `${pick(['Timber!', 'Cleaned up!', 'Through the gate!'])} ${bowl} knocks back ${bat}'s off stump.`
  if (o.wicket === 'caught') return `${bat} goes big and holes out ${pick(['at long-on', 'to deep midwicket', 'at cover', 'behind the stumps'])}. ${bowl} strikes.`
  if (o.wicket === 'lbw') return `Trapped in front! ${bat} is given out LBW to ${bowl}.`
  if (o.wicket === 'run_out') return `Mix-up in the middle and ${bat} is run out by a direct hit.`
  if (o.extraType === 'wide') return `${bowl} strays down leg. Wide called.`
  if (o.extraType === 'no_ball') return `Overstepped! No-ball from ${bowl}, free hit coming up.`
  if (o.extraType === 'leg_bye') return `Off the pad, they scamper a leg bye.`
  if (o.runsBat === 6) return `${pick(['Launched!', 'Massive!', 'Into the stands!'])} ${bat} clears ${pick(['long-on', 'deep square leg', 'the sightscreen', 'cow corner'])} for SIX.`
  if (o.runsBat === 4) return `${bat} ${pick(['drives through cover', 'pulls hard behind square', 'cuts past point', 'flicks off the pads'])} for FOUR.`
  if (o.runsBat === 0) return `${pick(['Good length', 'Full and straight', 'Back of a length'])} from ${bowl}, ${bat} ${pick(['defends', 'leaves it', 'is beaten'])}.`
  return `${bat} ${pick(['works it into the gap', 'taps it to mid-off', 'nudges to fine leg'])}, ${o.runsBat === 1 ? 'a single' : `${o.runsBat} runs`}.`
}

export interface FeedSnapshot {
  balls: Ball[]
  chat: ChatMessage[]
  leaderboard: LeaderRow[]
  /** points null = waiting for the over; void = the over was never bowled (innings ended first). */
  predictions: Record<string, { bucket: Bucket; points: number | null; void?: boolean }>
  /** First innings total when chasing. */
  target: number | null
  /** Simulator controls (admin dashboard). */
  paused: boolean
  speed: number
}

export class FeedError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const overKey = (innings: number, overNo: number) => `${innings}:${overNo}`

class DemoFeed {
  private listeners = new Set<() => void>()
  private timer: ReturnType<typeof setInterval> | null = null
  private chatTimes: number[] = []
  private fanPoints = new Map(DEMO_FANS.map((f) => [f, 0]))
  private myPoints = 0

  // Innings state
  private innings = 1
  private legal = 0
  private wickets = 0
  private runs = 0
  private striker = 0
  private nonStriker = 0
  private nextPos = 3
  private seq = 0
  private firstInningsRuns = 0

  snapshot: FeedSnapshot = { balls: [], chat: [], leaderboard: [], predictions: {}, target: null, paused: false, speed: 1 }

  constructor() {
    this.startInnings()
    // Backfill a finished first innings and most of the chase, so the page opens mid-match.
    const history: Ball[] = []
    while (this.innings === 1 || this.legal < 66) history.push(this.next())
    const start = Date.now() - history.length * BALL_INTERVAL_MS
    history.forEach((b, i) => (b.createdAt = new Date(start + i * BALL_INTERVAL_MS).toISOString()))
    for (const f of DEMO_FANS) this.fanPoints.set(f, Math.round(Math.random() * 18) * 5)
    this.snapshot = {
      ...this.snapshot,
      balls: history,
      leaderboard: this.board(),
      target: this.target(),
      chat: history
        .filter((b) => b.runsBat >= 4 || b.wicketType)
        .slice(-8)
        .map((b) => this.fanMessage(b)!),
    }
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    this.schedule()
    return () => {
      this.listeners.delete(fn)
      this.schedule()
    }
  }

  /** Runs the ball clock only while someone is watching and the simulator isn't paused. */
  private schedule() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (this.listeners.size && !this.snapshot.paused) {
      this.timer = setInterval(() => this.tick(), BALL_INTERVAL_MS / this.snapshot.speed)
    }
  }

  setPaused(paused: boolean) {
    this.emit({ paused })
    this.schedule()
  }

  setSpeed(speed: number) {
    this.emit({ speed })
    this.schedule()
  }

  /** Bowl one ball now (works while paused). */
  step() {
    this.tick()
  }

  /** Match manager scores a delivery by hand. Same path as the simulator, so seq and overs stay right. */
  recordBall(o: Outcome) {
    this.tick(o)
  }

  /** Match manager announcement, shown in fan chat. */
  announce(text: string) {
    const now = Date.now()
    const msg: ChatMessage = { id: `sys-${now}`, user: 'Match manager', text, system: true, createdAt: new Date(now).toISOString() }
    this.emit({ chat: [...this.snapshot.chat, msg].slice(-80) })
  }

  getSnapshot = () => this.snapshot

  private emit(patch: Partial<FeedSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((fn) => fn())
  }

  private battingSide() {
    return this.innings % 2 === 1 ? DEMO_MATCH.teams[0].name : DEMO_MATCH.teams[1].name
  }

  private side(team: string) {
    return DEMO_MATCH.players.filter((p) => p.team === team)
  }

  private target() {
    return this.innings % 2 === 0 ? this.firstInningsRuns + 1 : null
  }

  private startInnings() {
    const bat = this.side(this.battingSide())
    this.legal = this.wickets = this.runs = 0
    this.striker = bat[0].id
    this.nonStriker = bat[1].id
    this.nextPos = 3
  }

  private inningsOver() {
    const chasing = this.innings % 2 === 0
    return this.wickets === 10 || this.legal === DEMO_MATCH.oversPerInnings * 6 || (chasing && this.runs > this.firstInningsRuns)
  }

  private next(forced?: Outcome): Ball {
    const team = this.battingSide()
    const bowlers = this.side(team === DEMO_MATCH.teams[0].name ? DEMO_MATCH.teams[1].name : DEMO_MATCH.teams[0].name).slice(6)
    const overNo = Math.floor(this.legal / 6)
    const bowler = bowlers[overNo % bowlers.length]
    const batter = DEMO_MATCH.players.find((p) => p.id === this.striker)!
    const o = forced ?? outcome()
    const ball: Ball = {
      type: 'ball',
      seq: ++this.seq,
      innings: this.innings,
      battingTeam: team,
      overNo,
      ballInOver: (this.legal % 6) + 1,
      batterId: this.striker,
      nonStrikerId: this.nonStriker,
      bowlerId: bowler.id,
      runsBat: o.runsBat,
      extras: o.extras,
      extraType: o.extraType,
      wicketType: o.wicket,
      dismissedPlayerId: o.wicket ? this.striker : null,
      commentary: commentaryFor(o, batter, bowler),
      createdAt: new Date().toISOString(),
    }

    this.runs += o.runsBat + o.extras
    if (isLegal(ball)) this.legal++
    if (o.wicket) {
      this.wickets++
      const bat = this.side(team)
      if (this.nextPos <= 11) this.striker = bat[this.nextPos++ - 1].id
    } else if ((o.runsBat + (o.extraType === 'leg_bye' ? o.extras : 0)) % 2 === 1) {
      ;[this.striker, this.nonStriker] = [this.nonStriker, this.striker]
    }
    const overDone = isLegal(ball) && this.legal % 6 === 0
    if (overDone) [this.striker, this.nonStriker] = [this.nonStriker, this.striker]

    if (this.inningsOver()) {
      if (this.innings % 2 === 1) this.firstInningsRuns = this.runs
      this.innings++
      this.startInnings()
    }
    return ball
  }

  private tick(forced?: Outcome) {
    const ball = this.next(forced)
    const balls = [...this.snapshot.balls, ball].slice(-600)
    const patch: Partial<FeedSnapshot> = { balls, target: this.target() }

    const overDone = isLegal(ball) && ball.ballInOver === 6
    const inningsChanged = ball.innings !== this.innings
    if (overDone || inningsChanged) Object.assign(patch, this.scoreOver(balls, ball.innings, ball.overNo, inningsChanged))

    const msg = Math.random() < 0.55 ? this.fanMessage(ball) : null
    if (msg) patch.chat = [...this.snapshot.chat, msg].slice(-80)
    this.emit(patch)
  }

  private scoreOver(balls: Ball[], innings: number, overNo: number, inningsEnded: boolean): Partial<FeedSnapshot> {
    const runs = balls.filter((b) => b.innings === innings && b.overNo === overNo).reduce((s, b) => s + b.runsBat + b.extras, 0)
    for (const f of DEMO_FANS) {
      const guess = weighted<Bucket>([['0-5', 3], ['6-10', 5], ['11+', 2]])
      this.fanPoints.set(f, this.fanPoints.get(f)! + predictionPoints(guess, runs))
    }
    const key = overKey(innings, overNo)
    const mine = this.snapshot.predictions[key]
    const predictions = { ...this.snapshot.predictions }
    if (mine && mine.points === null) {
      const points = predictionPoints(mine.bucket, runs)
      this.myPoints += points
      predictions[key] = { ...mine, points }
    }
    // Innings over: any prediction for a later over of it can never be scored, so void it.
    if (inningsEnded) {
      for (const [k, p] of Object.entries(predictions)) {
        if (p.points === null && k.startsWith(`${innings}:`)) predictions[k] = { ...p, points: 0, void: true }
      }
    }
    return { predictions, leaderboard: this.board() }
  }

  private board(): LeaderRow[] {
    const rows: LeaderRow[] = [...this.fanPoints].map(([user, points]) => ({ user, points }))
    rows.push({ user: 'You', points: this.myPoints, mine: true })
    return rows.sort((a, b) => b.points - a.points)
  }

  private fanMessage(b: Ball): ChatMessage | null {
    const lines = b.wicketType ? FAN_LINES.wicket : b.runsBat === 6 ? FAN_LINES.six : b.runsBat === 4 ? FAN_LINES.four : b.runsBat === 0 && !b.extraType ? FAN_LINES.dot : null
    if (!lines) return null
    return { id: `fan-${b.seq}`, user: pick(DEMO_FANS), text: pick(lines), createdAt: b.createdAt }
  }

  /**
   * The over fans can still predict: always the one after the last ball's over.
   * Any delivery (a wide or no-ball too) starts an over and locks it.
   */
  openOver(): { innings: number; overNo: number } | null {
    const last = this.snapshot.balls.at(-1)
    if (!last) return null
    // A new innings that hasn't had a ball yet: its first over is open.
    if (last.innings !== this.innings) return { innings: this.innings, overNo: 0 }
    const overNo = last.overNo + 1
    if (overNo >= DEMO_MATCH.oversPerInnings) return null
    return { innings: this.innings, overNo }
  }

  predict(innings: number, overNo: number, bucket: Bucket) {
    const open = this.openOver()
    if (!open || open.innings !== innings || open.overNo !== overNo) throw new FeedError(409, 'That over has already started.')
    const key = overKey(innings, overNo)
    if (this.snapshot.predictions[key]) throw new FeedError(409, 'You already predicted this over.')
    this.emit({ predictions: { ...this.snapshot.predictions, [key]: { bucket, points: null } } })
  }

  postChat(user: string, text: string) {
    const now = Date.now()
    this.chatTimes = this.chatTimes.filter((t) => now - t < 10_000)
    if (this.chatTimes.length >= 5) throw new FeedError(429, 'Slow down: 5 messages per 10 seconds.')
    const lower = text.toLowerCase()
    if (BLOCKED_WORDS.some((w) => lower.includes(w))) throw new FeedError(422, 'Message blocked: keep it about the cricket.')
    this.chatTimes.push(now)
    const msg: ChatMessage = { id: `me-${now}`, user, text, mine: true, createdAt: new Date(now).toISOString() }
    this.emit({ chat: [...this.snapshot.chat, msg].slice(-80) })
  }
}

export const demoFeed = new DemoFeed()

