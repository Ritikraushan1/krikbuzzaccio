import { type FormEvent, useId, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import { Button } from '../../components/ui'
import { answerQuestion, SUGGESTED_QUESTIONS } from '../../live/ask'
import type { Ball, MatchInfo } from '../../live/types'
import { Panel } from './bits'

export function AskCard({ match, balls, target }: { match: MatchInfo; balls: Ball[]; target: number | null }) {
  const { status } = useAuth()
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<{ q: string; a: string; balls: number } | null>(null)
  const inputId = useId()

  const ask = (q: string) => {
    const value = q.trim()
    if (!value) return
    setAnswer({ q: value, a: answerQuestion(value, match, balls, target), balls: balls.length })
    setQuestion('')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask(question)
  }

  return (
    <Panel id="ask" eyebrow="Ask the match" title="Ask anything" className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-six/15 blur-3xl" />
      <p className="mb-3 text-sm text-muted">Answers come only from this match's ball-by-ball data. If the data can't tell, it says so.</p>

      {status === 'authenticated' ? (
        <>
          <form onSubmit={submit} className="flex gap-2">
            <label htmlFor={inputId} className="sr-only">
              Your question
            </label>
            <input
              id={inputId}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              placeholder="Who is the top scorer?"
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface-2 px-3 text-sm placeholder:text-muted focus:border-primary focus:outline-none"
            />
            <Button type="submit" disabled={!question.trim()}>
              Ask
            </Button>
          </form>
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Suggested questions">
            {SUGGESTED_QUESTIONS.map((q) => (
              <li key={q}>
                <button type="button" onClick={() => ask(q)} className="min-h-9 rounded-full border border-border px-3 text-xs font-medium text-muted hover:border-primary hover:text-primary">
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="rounded-xl bg-surface-2 px-3 py-3 text-center text-sm">
          <Link to="/login" className="font-semibold text-primary underline-offset-2 hover:underline">
            Log in
          </Link>{' '}
          to ask the match.
        </p>
      )}

      <div aria-live="polite">
        {answer && (
          <div className="mt-4 animate-rise rounded-2xl border border-border bg-surface-2 p-3">
            <p className="text-xs font-semibold text-muted">“{answer.q}”</p>
            <p className="mt-1 font-medium">{answer.a}</p>
            <p className="mt-2 text-[11px] text-muted">Answered from {answer.balls} balls of match data.</p>
          </div>
        )}
      </div>
    </Panel>
  )
}
