import type { ReactNode } from 'react'
import { type BallTone, ballLabel, ballTone } from '../../live/score'
import type { Ball, Team } from '../../live/types'
import { cx } from '../../lib/cx'


const chipTone: Record<BallTone, string> = {
  dot: 'bg-surface-2 text-muted ring-border',
  run: 'bg-surface text-text ring-border',
  four: 'bg-four text-white ring-four',
  six: 'bg-six text-white ring-six',
  wicket: 'bg-ball text-white ring-ball',
  extra: 'bg-warning-soft text-warning ring-warning/40',
}

// On the dark scoreboard the light chips need their own palette.
const chipToneDark: Record<BallTone, string> = {
  dot: 'bg-white/8 text-white/60 ring-white/15',
  run: 'bg-white/15 text-white ring-white/25',
  four: 'bg-four text-white ring-four',
  six: 'bg-six text-white ring-six',
  wicket: 'bg-ball text-white ring-ball',
  extra: 'bg-gold/20 text-gold ring-gold/40',
}

const toneName: Record<BallTone, string> = {
  dot: 'dot ball',
  run: 'runs',
  four: 'four',
  six: 'six',
  wicket: 'wicket',
  extra: 'extra',
}

export function BallChip({ ball, size = 'md', onDark, animate }: { ball: Ball; size?: 'sm' | 'md' | 'lg'; onDark?: boolean; animate?: boolean }) {
  const tone = ballTone(ball)
  const label = ballLabel(ball)
  return (
    <span
      title={ball.commentary}
      className={cx(
        'grid shrink-0 place-items-center rounded-full font-display font-bold ring-1 ring-inset tabular',
        size === 'sm' && 'size-6 text-[11px]',
        size === 'md' && 'size-8 text-sm',
        size === 'lg' && 'size-10 text-base',
        (onDark ? chipToneDark : chipTone)[tone],
        animate && 'animate-pop',
      )}
    >
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">
        {tone === 'run' ? `${ball.runsBat} ${ball.runsBat === 1 ? 'run' : 'runs'}` : tone === 'extra' ? label.replace('wd', ' wide').replace('nb', ' no ball').replace('lb', ' leg bye') : toneName[tone]}
      </span>
    </span>
  )
}

export function TeamCrest({ team, size = 'md' }: { team: Team; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      style={{ background: `radial-gradient(circle at 30% 25%, ${team.color}, color-mix(in oklab, ${team.color} 45%, black))` }}
      className={cx(
        'grid shrink-0 place-items-center rounded-full font-display font-extrabold tracking-wide text-white shadow-lg ring-2 ring-white/20',
        size === 'sm' && 'size-7 text-[10px]',
        size === 'md' && 'size-10 text-xs sm:size-12 sm:text-sm',
        size === 'lg' && 'size-12 text-sm sm:size-16 sm:text-lg',
      )}
    >
      {team.short}
    </span>
  )
}

/** Card shell with an anchor id so the mobile section nav can jump to it. */
export function Panel({ id, title, eyebrow, action, className, children }: { id: string; title: string; eyebrow?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cx('scroll-mt-section rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && <p className="text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{eyebrow}</p>}
          <h2 id={`${id}-title`} className="font-display text-xl font-bold tracking-wide uppercase">
            {title}
          </h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx('relative flex size-2', className)}>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-75" />
      <span className="relative inline-flex size-2 rounded-full bg-current" />
    </span>
  )
}

const avatarColors = ['#1d6fe0', '#0b8a4f', '#c2410c', '#7c3aed', '#be185d', '#0e7490', '#a16207']

export function Avatar({ name, mine }: { name: string; mine?: boolean }) {
  const hash = [...name].reduce((h, c) => h + c.charCodeAt(0), 0)
  return (
    <span
      aria-hidden="true"
      style={{ background: mine ? 'var(--primary)' : avatarColors[hash % avatarColors.length] }}
      className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  )
}
