import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import { Icon } from '../../components/Icon'
import { Button } from '../../components/ui'
import { demoFeed, FeedError } from '../../live/demoFeed'
import type { ChatMessage } from '../../live/types'
import { Avatar, LiveDot, Panel } from './bits'
import { cx } from '../../lib/cx'

const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })

export function ChatCard({ messages }: { messages: ChatMessage[] }) {
  const { user, status } = useAuth()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const stick = useRef(true)
  const inputId = useId()

  // Follow new messages only while the fan is already at the bottom, so reading back isn't interrupted.
  useEffect(() => {
    const el = listRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages])

  const send = (e: FormEvent) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || !user) return
    try {
      demoFeed.postChat(user.name.split(' ')[0], value)
      setText('')
      setError(null)
      stick.current = true
    } catch (err) {
      setError(err instanceof FeedError ? err.message : 'Could not send your message.')
    }
  }

  return (
    <Panel
      id="chat"
      eyebrow="Fan zone"
      title="Chat"
      action={
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
          <LiveDot /> Live
        </span>
      }
    >
      <ol
        ref={listRef}
        role="log"
        aria-label="Fan chat messages"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
        className="-mx-2 flex h-80 flex-col gap-2 overflow-y-auto overscroll-contain px-2 lg:h-96"
      >
        {messages.length === 0 && <li className="m-auto text-sm text-muted">No messages yet. Say hello!</li>}
        {messages.map((m) =>
          m.system ? (
            <li key={m.id} className="my-1 flex gap-2 rounded-xl border border-gold/50 bg-warning-soft px-3 py-2 text-sm">
              <Icon name="megaphone" className="mt-0.5 size-4 shrink-0 text-warning" />
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-warning uppercase">
                  Match manager · <time dateTime={m.createdAt}>{time.format(new Date(m.createdAt))}</time>
                </p>
                <p className="break-words">{m.text}</p>
              </div>
            </li>
          ) : (
          <li key={m.id} className={cx('flex items-end gap-2', m.mine && 'flex-row-reverse')}>
            <Avatar name={m.user} mine={m.mine} />
            <div className={cx('max-w-[80%] rounded-2xl px-3 py-2 text-sm', m.mine ? 'rounded-br-sm bg-primary text-primary-fg' : 'rounded-bl-sm bg-surface-2')}>
              <p className={cx('text-[11px] font-semibold', m.mine ? 'text-primary-fg/80' : 'text-muted')}>
                {m.mine ? 'You' : m.user} · <time dateTime={m.createdAt}>{time.format(new Date(m.createdAt))}</time>
              </p>
              <p className="break-words">{m.text}</p>
            </div>
          </li>
          ),
        )}
      </ol>

      {status === 'authenticated' ? (
        <form onSubmit={send} className="mt-3 flex gap-2">
          <label htmlFor={inputId} className="sr-only">
            Message
          </label>
          <input
            id={inputId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder="Say something about the match…"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface-2 px-3 text-sm placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <Button type="submit" disabled={!text.trim()}>
            Send
          </Button>
        </form>
      ) : (
        <p className="mt-3 rounded-xl bg-surface-2 px-3 py-3 text-center text-sm">
          <Link to="/login" className="font-semibold text-primary underline-offset-2 hover:underline">
            Log in
          </Link>{' '}
          to join the chat.
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </Panel>
  )
}
