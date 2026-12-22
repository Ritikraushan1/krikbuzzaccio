import { useState } from 'react'
import { cx } from '../../../lib/cx'
import { useDocumentTitle } from '../../../lib/useDocumentTitle'
import { Sparkline } from '../dashboard/charts'
import { type FlaggedMessage, useControlRoomStats } from '../dashboard/demoStats'
import { Icon } from '../../../components/Icon'
import { ConsoleHeader, PersonAvatar, PreviewNote, StatTile } from '../ui'

const num = new Intl.NumberFormat('en-IN')
const ago = (t: number) => {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000))
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`
}

type Decision = { id: number; user: string; text: string; outcome: 'blocked' | 'allowed' | 'muted' }

export function ModerationPage() {
  useDocumentTitle('Moderation')
  const { stats, resolveFlag } = useControlRoomStats()
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [aiOn, setAiOn] = useState(true)
  const [strict, setStrict] = useState(false)
  const chat = stats.chatPerMin.at(-1)!

  const decide = (f: FlaggedMessage, outcome: Decision['outcome']) => {
    resolveFlag(f.id)
    setDecisions((d) => [{ id: f.id, user: f.user, text: f.text, outcome }, ...d].slice(0, 6))
  }

  return (
    <>
      <ConsoleHeader eyebrow="Community" title="Moderation" description="AI blocks abuse before it reaches the chat (fans get HTTP 422). Anything it isn't sure about waits here for a person." />
      <PreviewNote>The queue and decisions are simulated until the chat API is connected.</PreviewNote>

      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="In the queue" value={stats.flagged.length} hint={stats.flagged.length ? 'Waiting for review' : 'All clear'} tone={stats.flagged.length ? 'warning' : 'good'} />
        <StatTile label="Blocked today" value={num.format(stats.blockedToday)} hint="By AI moderation" />
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
          <dt className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">Chat / min</dt>
          <dd className="mt-1 font-display text-3xl leading-none font-bold tabular sm:text-4xl">{num.format(chat)}</dd>
          <dd className="mt-2">
            <Sparkline data={stats.chatPerMin} />
          </dd>
        </div>
        <StatTile label="Rate limit" value="5 / 10 s" hint="Per fan, per match" />
      </dl>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="queue-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="queue-title" className="font-display text-xl font-bold tracking-wide uppercase">
              Review queue
            </h2>
            <span className="text-xs text-muted">Newest first</span>
          </div>
          {stats.flagged.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl bg-surface-2 px-4 py-12 text-center">
              <Icon name="check" className="size-8 text-primary" />
              <p className="font-semibold">Queue is clear</p>
              <p className="text-sm text-muted">New flags show up here as they happen.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {stats.flagged.map((f) => (
                <li key={f.id} className="animate-rise rounded-xl border border-border p-4">
                  <div className="flex items-start gap-3">
                    <PersonAvatar name={f.user} className="size-10 text-sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-semibold">@{f.user}</span>
                        <span className="text-xs text-muted">{ago(f.at)} · India vs Australia</span>
                      </div>
                      <p className="mt-1 rounded-lg bg-surface-2 px-3 py-2 text-sm break-words">“{f.text}”</p>
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-0.5 text-xs font-semibold text-danger">
                        <Icon name="moderation" className="size-3.5" /> {f.reason}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button type="button" onClick={() => decide(f, 'blocked')} className="min-h-10 rounded-lg bg-danger px-2 text-xs font-semibold text-white hover:brightness-110 sm:text-sm">
                      Keep blocked
                    </button>
                    <button type="button" onClick={() => decide(f, 'muted')} className="min-h-10 rounded-lg border border-danger/40 px-2 text-xs font-semibold text-danger hover:bg-danger-soft sm:text-sm">
                      Block + mute 10 min
                    </button>
                    <button type="button" onClick={() => decide(f, 'allowed')} className="min-h-10 rounded-lg border border-border px-2 text-xs font-semibold hover:bg-surface-2 sm:text-sm">
                      Allow
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section aria-labelledby="rules-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
            <h2 id="rules-title" className="mb-3 font-display text-xl font-bold tracking-wide uppercase">
              Rules
            </h2>
            <Toggle label="AI moderation" hint="Check every message before it's posted" checked={aiOn} onChange={setAiOn} />
            <Toggle label="Strict mode" hint="Also hold mild profanity for review" checked={strict} onChange={setStrict} />
            <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
              <p className="font-medium">Always blocked</p>
              <p className="mt-1 text-muted">Abuse aimed at a person, hate speech, threats, spam and betting links.</p>
            </div>
          </section>

          <section aria-labelledby="decisions-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
            <h2 id="decisions-title" className="mb-3 font-display text-xl font-bold tracking-wide uppercase">
              Your decisions
            </h2>
            {decisions.length === 0 ? (
              <p className="text-sm text-muted">Decisions you make in the queue are listed here.</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-live="polite">
                {decisions.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 text-sm">
                    <span
                      className={cx(
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        d.outcome === 'allowed' ? 'bg-primary-soft text-primary' : 'bg-danger-soft text-danger',
                      )}
                    >
                      {d.outcome === 'allowed' ? 'Allowed' : d.outcome === 'muted' ? 'Muted' : 'Blocked'}
                    </span>
                    <span className="truncate">
                      @{d.user}: {d.text}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 border-b border-border py-3 last:border-0">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-border transition peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
        <span className={cx('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition', checked && 'translate-x-5')} />
      </span>
    </label>
  )
}
