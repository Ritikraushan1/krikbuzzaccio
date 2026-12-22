// "Ask the match", answered only from the ball data. Anything it can't compute gets a refusal,
// never a guess — the same guardrail the server-side LLM will run under.

import { oversText, runRate, scoreInnings } from './score'
import type { Ball, MatchInfo } from './types'

export const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'How many sixes so far?',
  'What is the required run rate?',
]

export function answerQuestion(question: string, match: MatchInfo, balls: Ball[], target: number | null): string {
  const q = question.toLowerCase()
  const last = balls.at(-1)
  if (!last) return 'No balls have been bowled yet, so there is nothing to answer from.'
  const innings = last.innings
  const s = scoreInnings(match, balls, innings)
  const all = [...new Set(balls.map((b) => b.innings))].map((i) => scoreInnings(match, balls, i))

  if (/top scorer|highest score|most runs|best bat/.test(q)) {
    const best = all.flatMap((i) => i.batters).sort((a, b) => b.runs - a.runs)[0]
    return best ? `${best.player.name} (${best.player.team}) with ${best.runs} off ${best.balls} balls.` : 'Nobody has scored yet.'
  }
  if (/wicket.*(most|best)|(most|best).*wicket|best bowl/.test(q)) {
    const best = all.flatMap((i) => i.bowlers).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0]
    return best?.wickets ? `${best.player.name}: ${best.wickets}/${best.runs} in ${oversText(best.legalBalls)} overs.` : 'No bowler has taken a wicket yet.'
  }
  if (/six/.test(q)) {
    const n = balls.filter((b) => b.runsBat === 6 && !b.extraType).length
    return `${n} six${n === 1 ? '' : 'es'} in the match so far.`
  }
  if (/four|boundar/.test(q)) {
    const n = balls.filter((b) => b.runsBat === 4 && !b.extraType).length
    return `${n} four${n === 1 ? '' : 's'} in the match so far.`
  }
  if (/required|rrr|need/.test(q)) {
    if (!target) return `${s.battingTeam} are batting first, so there is no target yet.`
    const ballsLeft = match.oversPerInnings * 6 - s.legalBalls
    const need = target - s.runs
    return `${s.battingTeam} need ${need} from ${ballsLeft} balls, a required rate of ${runRate(need, ballsLeft).toFixed(2)}.`
  }
  if (/run rate|crr/.test(q)) return `${s.battingTeam} are scoring at ${runRate(s.runs, s.legalBalls).toFixed(2)} an over.`
  if (/score|how many runs/.test(q)) return `${s.battingTeam} are ${s.runs}/${s.wickets} after ${oversText(s.legalBalls)} overs.`
  if (/extra/.test(q)) return `${balls.reduce((n, b) => n + b.extras, 0)} extras conceded in the match.`

  return "I can only answer from this match's ball-by-ball data, and that doesn't tell me. Try asking about runs, wickets, sixes or the run rate."
}
