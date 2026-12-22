import { type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { DEMO_MATCH } from '../live/demoFeed'
import { useLiveMatch } from '../live/useLiveMatch'
import { buildView, type MatchView, oversOf, scoreText } from '../live/view'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import { AskCard } from './live/AskCard'
import { BallChip, TeamCrest } from './live/bits'
import { cx } from '../lib/cx'
import { ChatCard } from './live/ChatCard'
import { Commentary } from './live/Commentary'
import { Leaderboard } from './live/Leaderboard'
import { OverChart } from './live/OverChart'
import { PredictCard } from './live/PredictCard'
import { Scoreboard } from './live/Scoreboard'
import { Scorecard } from './live/Scorecard'

const SECTIONS = [
  { id: 'predict', label: 'Predict' },
  { id: 'commentary', label: 'Commentary' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask' },
  { id: 'leaderboard', label: 'Leaders' },
  { id: 'overs', label: 'Overs' },
  { id: 'scorecard', label: 'Scorecard' },
]

export function HomePage() {
  const feed = useLiveMatch()
  const match = DEMO_MATCH
  const view = useMemo(() => buildView(match, feed.balls, feed.target), [match, feed.balls, feed.target])
  const heroRef = useRef<HTMLElement>(null)
  const heroVisible = useInView(heroRef)

  useDocumentTitle(view ? `${view.battingTeam.short} ${scoreText(view.current)} (${oversOf(view.current)})` : 'Match centre')

  if (!view) return null

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      <Scoreboard ref={heroRef} match={match} view={view} />

      {/* Sticky strip: compact score once the big board scrolls away, and section tabs on small screens. */}
      <div className={cx('sticky top-14 z-[5] -mx-4 border-b border-border bg-bg/90 px-4 backdrop-blur sm:top-16 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8', heroVisible && 'lg:hidden')}>
        {!heroVisible && <MiniScore view={view} />}
        <nav aria-label="Match sections" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto py-2 lg:hidden">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="flex min-h-9 shrink-0 items-center rounded-full border border-border bg-surface px-3.5 text-sm font-medium hover:border-primary hover:text-primary">
              {s.label}
            </a>
          ))}
        </nav>
      </div>

      <p className="-mt-1 flex items-center gap-2 text-xs text-muted">
        <span className="rounded bg-warning-soft px-1.5 py-0.5 font-semibold text-warning">Preview</span>
        Running on a built-in demo feed until the live match server is connected.
      </p>

      {/* Mobile: one column ordered by what fans reach for first. lg: feed + stats | fan zone. 2xl: stats | feed | fan zone. */}
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_400px] 2xl:grid-rows-1">
        <div className="contents lg:col-start-1 lg:row-start-1 lg:flex lg:min-w-0 lg:flex-col lg:gap-5 lg:self-start 2xl:col-start-2">
          <div className="order-2 min-w-0">
            <Commentary match={match} balls={feed.balls} />
          </div>
        </div>

        <div className="contents lg:col-start-1 lg:row-start-2 lg:flex lg:min-w-0 lg:flex-col lg:gap-5 lg:self-start 2xl:col-start-1 2xl:row-start-1">
          <div className="order-6 min-w-0">
            <OverChart match={match} view={view} />
          </div>
          <div className="order-7 min-w-0">
            <Scorecard view={view} />
          </div>
        </div>

        <aside aria-label="Fan zone" className="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:min-w-0 lg:flex-col lg:gap-5 lg:self-start 2xl:col-start-3 2xl:row-span-1">
          <div className="order-1 min-w-0">
            <PredictCard view={view} feed={feed} />
          </div>
          <div className="order-3 min-w-0">
            <ChatCard messages={feed.chat} />
          </div>
          <div className="order-4 min-w-0">
            <AskCard match={match} balls={feed.balls} target={feed.target} />
          </div>
          <div className="order-5 min-w-0">
            <Leaderboard rows={feed.leaderboard} />
          </div>
        </aside>
      </div>
    </div>
  )
}

function MiniScore({ view }: { view: MatchView }) {
  return (
    <div className="flex items-center gap-3 border-b border-border py-2 lg:border-0">
      <TeamCrest team={view.battingTeam} size="sm" />
      <p className="font-display text-xl leading-none font-bold tabular">
        {scoreText(view.current)} <span className="text-sm font-semibold text-muted">({oversOf(view.current)})</span>
      </p>
      {view.need !== null && view.need > 0 && <p className="hidden truncate text-sm text-muted sm:block">Need {view.need} from {view.ballsLeft}</p>}
      <ol className="ml-auto flex gap-1" aria-label="Last balls">
        {view.thisOver.slice(-4).map((b) => (
          <li key={b.seq}>
            <BallChip ball={b} size="sm" />
          </li>
        ))}
      </ol>
    </div>
  )
}

function useInView(ref: RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // Treat the board as gone once less than a fifth of it is on screen.
    const io = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio > 0.2), { threshold: [0, 0.2, 1] })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return visible
}
