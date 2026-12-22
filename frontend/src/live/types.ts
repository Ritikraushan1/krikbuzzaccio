// Shapes mirror the API contract (GET /api/matches/:id/balls, WS `{ type: 'ball', seq }`)
// so the demo feed can be swapped for the real socket without touching the UI.

export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye'
export type WicketType = 'bowled' | 'caught' | 'lbw' | 'run_out' | 'stumped'

export interface Player {
  id: number
  team: string
  name: string
  position: number
}

export interface Team {
  name: string
  short: string
  /** Brand colour for the team crest. */
  color: string
}

export interface MatchInfo {
  id: string
  title: string
  venue: string
  oversPerInnings: number
  teams: [Team, Team]
  players: Player[]
}

export interface Ball {
  type: 'ball'
  seq: number
  innings: number
  battingTeam: string
  overNo: number
  ballInOver: number
  batterId: number
  nonStrikerId: number
  bowlerId: number
  runsBat: number
  extras: number
  extraType: ExtraType | null
  wicketType: WicketType | null
  dismissedPlayerId: number | null
  commentary: string
  createdAt: string
}

export type Bucket = '0-5' | '6-10' | '11+'

export interface ChatMessage {
  id: string
  user: string
  text: string
  mine?: boolean
  /** Announcement from the match manager, pinned-style in fan chat. */
  system?: boolean
  createdAt: string
}

export interface LeaderRow {
  user: string
  points: number
  mine?: boolean
}
