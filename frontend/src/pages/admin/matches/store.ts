// Admin match list, kept in the browser until the matches API exists.
// Saved to localStorage so matches you add survive a reload (per browser only).

import { useSyncExternalStore } from 'react'

export type MatchStatus = 'scheduled' | 'live' | 'completed'
export type MatchFormat = 'T20' | 'T10' | 'ODI'

export const OVERS: Record<MatchFormat, number> = { T10: 10, T20: 20, ODI: 50 }

export interface Manager {
  id: number
  name: string
  email: string
}

export interface AdminMatch {
  id: string
  teamA: string
  teamB: string
  format: MatchFormat
  venue: string
  startsAt: string
  status: MatchStatus
  managerId: number | null
  /** Share of all connected fans watching this match while it's live. */
  audienceShare: number
  createdAt: string
  /** Pre-match checklist the match manager works through before going live. */
  setup?: MatchSetup
}

export interface MatchSetup {
  toss?: { winner: string; elected: 'bat' | 'bowl' }
  xiConfirmed: string[]
  commentators: number[]
  aiCommentary: boolean
  streamCheckedAt?: string
}

export const COMMENTATORS = [
  { id: 6, name: 'Harsha B.' },
  { id: 7, name: 'Ravi S.' },
]

export const emptySetup = (): MatchSetup => ({ xiConfirmed: [], commentators: [], aiCommentary: true })

/** Steps done out of 4: toss, both XIs, commentary desk, stream check. */
export function setupProgress(m: AdminMatch) {
  const s = m.setup ?? emptySetup()
  const steps = [!!s.toss, s.xiConfirmed.includes(m.teamA) && s.xiConfirmed.includes(m.teamB), s.commentators.length > 0 || s.aiCommentary, !!s.streamCheckedAt]
  return { done: steps.filter(Boolean).length, total: steps.length, steps }
}

export const MANAGERS: Manager[] = [
  { id: 101, name: 'Aditi Rao', email: 'aditi@krikbuzz.local' },
  { id: 102, name: 'Farhan Sheikh', email: 'farhan@krikbuzz.local' },
  { id: 103, name: 'Karthik Iyer', email: 'karthik@krikbuzz.local' },
]

const KEY = 'krikbuzz.adminMatches.v2'
const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString()

const SEED: AdminMatch[] = [
  { id: 'demo', teamA: 'India', teamB: 'Australia', format: 'T20', venue: 'Wankhede Stadium, Mumbai', startsAt: hours(-1.2), status: 'live', managerId: 101, audienceShare: 0.72, createdAt: hours(-72) },
  { id: 'mi-vs-csk', teamA: 'Mumbai Indians', teamB: 'Chennai Super Kings', format: 'T20', venue: 'M. A. Chidambaram Stadium, Chennai', startsAt: hours(-0.4), status: 'live', managerId: 102, audienceShare: 0.28, createdAt: hours(-60) },
  { id: 'rcb-vs-kkr', teamA: 'Royal Challengers Bengaluru', teamB: 'Kolkata Knight Riders', format: 'T20', venue: 'M. Chinnaswamy Stadium, Bengaluru', startsAt: hours(5), status: 'scheduled', managerId: null, audienceShare: 0, createdAt: hours(-30) },
  { id: 'eng-vs-sa', teamA: 'England', teamB: 'South Africa', format: 'ODI', venue: "Lord's, London", startsAt: hours(26), status: 'scheduled', managerId: 103, audienceShare: 0, createdAt: hours(-20), setup: { toss: undefined, xiConfirmed: ['England'], commentators: [6], aiCommentary: true } },
  { id: 'gt-vs-rr', teamA: 'Gujarat Titans', teamB: 'Rajasthan Royals', format: 'T20', venue: 'Narendra Modi Stadium, Ahmedabad', startsAt: hours(30), status: 'scheduled', managerId: 101, audienceShare: 0, createdAt: hours(-10), setup: { toss: undefined, xiConfirmed: ['Gujarat Titans'], commentators: [], aiCommentary: true } },
  { id: 'sl-vs-ban', teamA: 'Sri Lanka', teamB: 'Bangladesh', format: 'ODI', venue: 'R. Premadasa Stadium, Colombo', startsAt: hours(76), status: 'scheduled', managerId: 101, audienceShare: 0, createdAt: hours(-8) },
  { id: 'nz-vs-pak', teamA: 'New Zealand', teamB: 'Pakistan', format: 'T20', venue: 'Eden Park, Auckland', startsAt: hours(-28), status: 'completed', managerId: 101, audienceShare: 0, createdAt: hours(-90) },
]

function load(): AdminMatch[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as AdminMatch[]
  } catch {
    // Blocked or corrupt storage: fall back to the seed list.
  }
  return SEED
}

let matches = load()
const listeners = new Set<() => void>()

function commit(next: AdminMatch[]) {
  matches = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Not persisted; still works for this session.
  }
  listeners.forEach((fn) => fn())
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const useAdminMatches = () => useSyncExternalStore(subscribe, () => matches)

export const slugFor = (a: string, b: string) =>
  `${a}-vs-${b}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)

export interface NewMatch {
  teamA: string
  teamB: string
  format: MatchFormat
  venue: string
  startsAt: string
  managerId: number | null
}

export function addMatch(input: NewMatch): AdminMatch {
  let id = slugFor(input.teamA, input.teamB)
  for (let n = 2; matches.some((m) => m.id === id); n++) id = `${slugFor(input.teamA, input.teamB)}-${n}`
  const match: AdminMatch = { ...input, id, status: 'scheduled', audienceShare: 0, createdAt: new Date().toISOString() }
  commit([match, ...matches])
  return match
}

export function assignManager(matchId: string, managerId: number | null) {
  commit(matches.map((m) => (m.id === matchId ? { ...m, managerId } : m)))
}

export function updateSetup(matchId: string, patch: Partial<MatchSetup>) {
  commit(matches.map((m) => (m.id === matchId ? { ...m, setup: { ...(m.setup ?? emptySetup()), ...patch } } : m)))
}

/** The sample manager record for a signed-in user (matched by email). */
export const managerForEmail = (email: string | undefined) => MANAGERS.find((m) => m.email === email) ?? null

export function setStatus(matchId: string, status: MatchStatus) {
  commit(matches.map((m) => (m.id === matchId ? { ...m, status } : m)))
}

export const managerById = (id: number | null) => MANAGERS.find((m) => m.id === id) ?? null

export const teamShort = (name: string) => {
  const words = name.split(/\s+/)
  return (words.length > 1 ? words.map((w) => w[0]).join('') : name.slice(0, 3)).slice(0, 3).toUpperCase()
}

/** Stable colour per team name for crests. */
export function teamColor(name: string) {
  const palette = ['#1d6fe0', '#f2b705', '#0b8a4f', '#c2410c', '#7c3aed', '#be185d', '#0e7490', '#b91c1c']
  const hash = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  return palette[hash % palette.length]
}
