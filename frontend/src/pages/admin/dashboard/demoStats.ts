// Preview numbers for the control room until the backend exposes metrics.
// Shaped like what the real endpoints will return, and ticking so the page feels live.

import { useSyncExternalStore } from 'react'
import type { IconName } from '../../../components/Icon'
import type { Point } from './charts'

const TICK_MS = 3000
const WINDOW = 40 // points: the last 2 minutes at one point every 3 s

export type Severity = 'ok' | 'warning' | 'critical'

export interface Service {
  name: string
  detail: string
  severity: Severity
}

export interface FlaggedMessage {
  id: number
  user: string
  text: string
  reason: string
  at: number
}

export interface ActivityItem {
  id: number
  icon: IconName
  text: string
  at: number
}

export interface ControlRoomStats {
  fansOnline: Point[]
  fanoutP95: Point[]
  instances: { name: string; connections: number }[]
  chatPerMin: number[]
  blockedToday: number
  signupsToday: number
  commentary: { ai: number; template: number; avgMs: number }
  ask: { answered: number; refused: number }
  services: Service[]
  flagged: FlaggedMessage[]
  activity: ActivityItem[]
  roles: { role: string; count: number }[]
}

const FLAGGED: Omit<FlaggedMessage, 'id' | 'at'>[] = [
  { user: 'kabir_77', text: 'umpire is a total id***, get him off', reason: 'Abuse aimed at a person' },
  { user: 'ipl_fan_99', text: 'Join my channel for FREE betting tips 💰💰', reason: 'Spam / gambling link' },
  { user: 'rohan.k', text: 'you all are losers if you support them', reason: 'Insult aimed at fans' },
  { user: 'meera_s', text: 'what a stu**d shot that was', reason: 'Profanity' },
]

const EVENTS: [IconName, string][] = [
  ['signup', 'New fan signed up: Ishaan'],
  ['moderation', 'Chat message blocked by AI moderation'],
  ['target', 'Over scored: 1,284 predictions settled'],
  ['mic', 'AI commentary fell back to template (LLM over 1.5 s)'],
  ['login', 'Admin signed in from a new device'],
  ['signup', 'New fan signed up: Zoya'],
  ['refresh', 'WebSocket hub: 312 fans reconnected and replayed missed balls'],
]

const walk = (prev: number, drift: number, noise: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, prev + drift + (Math.random() - 0.5) * noise))

function seedSeries(start: number, step: (v: number) => number): Point[] {
  const now = Date.now()
  const out: Point[] = []
  let v = start
  for (let i = WINDOW - 1; i >= 0; i--) {
    v = step(v)
    out.push({ t: now - i * TICK_MS, v })
  }
  return out
}

const fansStep = (v: number) => Math.round(walk(v, 60, 900, 30_000, 90_000))
const p95Step = (v: number) => Math.round(Math.random() < 0.06 ? 640 + Math.random() * 260 : walk(v, 0, 60, 140, 420))

function initial(): ControlRoomStats {
  const fansOnline = seedSeries(46_800, fansStep)
  const now = Date.now()
  return {
    fansOnline,
    fanoutP95: seedSeries(240, p95Step),
    instances: split(fansOnline.at(-1)!.v),
    chatPerMin: Array.from({ length: 20 }, () => Math.round(380 + Math.random() * 220)),
    blockedToday: 137,
    signupsToday: 2_418,
    commentary: { ai: 1_731, template: 109, avgMs: 640 },
    ask: { answered: 8_904, refused: 1_122 },
    services: [
      { name: 'API', detail: 'p95 84 ms', severity: 'ok' },
      { name: 'WebSocket hub', detail: '2 instances', severity: 'ok' },
      { name: 'Redis pub/sub', detail: 'lag 3 ms', severity: 'ok' },
      { name: 'LLM', detail: 'fallback 5.9%', severity: 'warning' },
    ],
    flagged: FLAGGED.map((f, i) => ({ ...f, id: i + 1, at: now - (i + 1) * 47_000 })),
    activity: EVENTS.slice(0, 5).map(([icon, text], i) => ({ id: i + 1, icon, text, at: now - (i + 1) * 31_000 })),
    roles: [
      { role: 'Fans', count: 48_210 },
      { role: 'Commentators', count: 6 },
      { role: 'Match managers', count: 3 },
      { role: 'Admins', count: 2 },
      { role: 'Super admins', count: 1 },
    ],
  }
}

/** Two hub instances share the load roughly evenly behind nginx. */
function split(total: number) {
  const a = Math.round(total * (0.48 + Math.random() * 0.04))
  return [
    { name: 'backend-1', connections: a },
    { name: 'backend-2', connections: total - a },
  ]
}

let nextId = 100

function tick(s: ControlRoomStats): ControlRoomStats {
  const now = Date.now()
  const fans = fansStep(s.fansOnline.at(-1)!.v)
  const p95 = p95Step(s.fanoutP95.at(-1)!.v)
  const ai = Math.random() < 0.94
  const [icon, text] = EVENTS[Math.floor(Math.random() * EVENTS.length)]
  const activity = Math.random() < 0.35 ? [{ id: nextId++, icon, text, at: now }, ...s.activity].slice(0, 8) : s.activity
  const flagged =
    Math.random() < 0.08 && s.flagged.length < 6
      ? [{ ...FLAGGED[Math.floor(Math.random() * FLAGGED.length)], id: nextId++, at: now }, ...s.flagged]
      : s.flagged
  return {
    ...s,
    fansOnline: [...s.fansOnline.slice(1), { t: now, v: fans }],
    fanoutP95: [...s.fanoutP95.slice(1), { t: now, v: p95 }],
    instances: split(fans),
    chatPerMin: [...s.chatPerMin.slice(1), Math.round(walk(s.chatPerMin.at(-1)!, 0, 120, 200, 900))],
    blockedToday: s.blockedToday + (flagged !== s.flagged ? 1 : 0),
    signupsToday: s.signupsToday + Math.round(Math.random() * 3),
    commentary: { ai: s.commentary.ai + (ai ? 1 : 0), template: s.commentary.template + (ai ? 0 : 1), avgMs: Math.round(walk(s.commentary.avgMs, 0, 80, 380, 1200)) },
    ask: { answered: s.ask.answered + Math.round(Math.random() * 6), refused: s.ask.refused + (Math.random() < 0.3 ? 1 : 0) },
    flagged,
    activity,
  }
}

// One shared store so the header and the dashboard show the same numbers.
let current = initial()
let timer: ReturnType<typeof setInterval> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

function subscribe(fn: () => void) {
  listeners.add(fn)
  timer ??= setInterval(() => {
    current = tick(current)
    emit()
  }, TICK_MS)
  return () => {
    listeners.delete(fn)
    if (!listeners.size && timer) {
      clearInterval(timer)
      timer = null
    }
  }
}

export function useControlRoomStats() {
  const stats = useSyncExternalStore(subscribe, () => current)
  /** Moderator decisions only change the preview queue. */
  const resolveFlag = (id: number) => {
    current = { ...current, flagged: current.flagged.filter((f) => f.id !== id) }
    emit()
  }
  return { stats, resolveFlag }
}
