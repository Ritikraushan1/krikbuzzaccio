import type { ReactNode } from 'react'
import { cx } from '../../lib/cx'
import { teamColor, teamShort } from './matches/store'

export function ConsoleHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">{eyebrow}</p>}
        <h1 className="font-display text-4xl font-bold tracking-wide uppercase sm:text-5xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function PreviewNote({ children }: { children: ReactNode }) {
  return (
    <p className="-mt-3 mb-5 flex items-center gap-2 text-xs text-muted">
      <span className="rounded bg-warning-soft px-1.5 py-0.5 font-semibold text-warning">Preview</span>
      {children}
    </p>
  )
}

export function StatTile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'live' | 'warning' | 'good' }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
        {tone === 'live' && <span className="size-2 rounded-full bg-ball" aria-hidden="true" />}
        {label}
      </dt>
      <dd className={cx('mt-1 font-display text-3xl leading-none font-bold tabular sm:text-4xl', tone === 'warning' && 'text-warning', tone === 'good' && 'text-primary')}>{value}</dd>
      {hint && <dd className="mt-1 text-xs text-muted">{hint}</dd>}
    </div>
  )
}

export function Crest({ name, className = 'size-9 text-[11px]' }: { name: string; className?: string }) {
  const color = teamColor(name)
  return (
    <span
      aria-hidden="true"
      style={{ background: `radial-gradient(circle at 30% 25%, ${color}, color-mix(in oklab, ${color} 45%, black))` }}
      className={cx('grid shrink-0 place-items-center rounded-full font-display font-extrabold tracking-wide text-white ring-2 ring-surface', className)}
    >
      {teamShort(name)}
    </span>
  )
}

const avatarColors = ['#1d6fe0', '#0b8a4f', '#c2410c', '#7c3aed', '#be185d', '#0e7490']

export function PersonAvatar({ name, className = 'size-8 text-xs' }: { name: string; className?: string }) {
  const hash = [...name].reduce((h, c) => h + c.charCodeAt(0), 0)
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  return (
    <span aria-hidden="true" style={{ background: avatarColors[hash % avatarColors.length] }} className={cx('grid shrink-0 place-items-center rounded-full font-semibold text-white', className)}>
      {initials}
    </span>
  )
}
