import { type KeyboardEvent, type PointerEvent, useEffect, useId, useRef, useState } from 'react'
import { cx } from '../../../lib/cx'

export interface Point {
  t: number
  v: number
}

const H = 200
const PAD = { top: 12, right: 12, bottom: 24, left: 58 }
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })

/**
 * One series over time: area + 2px line, crosshair tooltip on hover and arrow keys,
 * optional dashed threshold (e.g. the 1 s fan-out budget).
 */
export function TrendChart({
  data,
  label,
  color = 'var(--series-1)',
  format,
  threshold,
  min = 0,
}: {
  data: Point[]
  label: string
  color?: string
  format: (v: number) => string
  threshold?: { value: number; label: string }
  min?: number
}) {
  const [active, setActive] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const gradId = useId()
  // Draw at the real pixel width so text and strokes keep their true size at any card width.
  const [W, setW] = useState(640)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setW(Math.max(240, Math.round(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  if (data.length < 2) return null

  const values = data.map((d) => d.v)
  const top = Math.max(...values, threshold?.value ?? 0) * 1.1
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (i / (data.length - 1)) * plotW
  const y = (v: number) => PAD.top + plotH - ((v - min) / (top - min)) * plotH
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join('')
  const area = `${line}L${x(data.length - 1)},${y(min)}L${x(0)},${y(min)}Z`
  const ticks = [min, min + (top - min) / 2, top]
  const latest = data.at(-1)!
  const shown = active ?? data.length - 1

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    setActive(Math.round(Math.min(Math.max((px - PAD.left) / plotW, 0), 1) * (data.length - 1)))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? data.length - 1) - 1))
    else if (e.key === 'ArrowRight') setActive((i) => Math.min(data.length - 1, (i ?? data.length - 1) + 1))
    else return
    e.preventDefault()
  }

  return (
    <div ref={boxRef} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        className="block max-w-full touch-pan-y select-none focus-visible:outline-2"
        role="img"
        aria-label={`${label}. Latest ${format(latest.v)}, low ${format(Math.min(...values))}, high ${format(Math.max(...values))}. Use left and right arrows to read values.`}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="stroke-border" strokeDasharray={i ? '2 4' : undefined} />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-muted text-[11px] tabular">
              {format(t)}
            </text>
          </g>
        ))}
        {threshold && (
          <g>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(threshold.value)} y2={y(threshold.value)} className="stroke-danger" strokeWidth={1.5} strokeDasharray="6 4" />
            <text x={W - PAD.right} y={y(threshold.value) - 6} textAnchor="end" className="fill-danger text-[11px] font-semibold">
              {threshold.label}
            </text>
          </g>
        )}
        <path d={area} fill={`url(#${gradId})`} />
        <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={y(min)} className={cx('stroke-muted', active === null && 'opacity-0')} strokeWidth={1} />
        <circle cx={x(shown)} cy={y(data[shown].v)} r={5} fill={color} className="stroke-surface" strokeWidth={2} />
        <text x={PAD.left} y={H - 6} className="fill-muted text-[11px]">
          {time.format(data[0].t)}
        </text>
        <text x={W - PAD.right} y={H - 6} textAnchor="end" className="fill-muted text-[11px]">
          now
        </text>
      </svg>
      {active !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs shadow-lg"
          style={{ left: `${(x(active) / W) * 100}%` }}
        >
          <p className="flex items-center gap-1.5 font-semibold tabular">
            <span className="h-0.5 w-3 rounded" style={{ background: color }} />
            {format(data[active].v)}
          </p>
          <p className="text-muted">{time.format(data[active].t)}</p>
        </div>
      )}
    </div>
  )
}

/** Tiny inline trend for stat tiles. Decorative: the tile states the number. */
export function Sparkline({ data, color = 'var(--series-1)' }: { data: number[]; color?: string }) {
  if (data.length < 2) return null
  const lo = Math.min(...data)
  const hi = Math.max(...data)
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${28 - ((v - lo) / (hi - lo || 1)) * 24}`).join(' ')
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

/** Horizontal bars with the value written on each row, so nothing depends on hover. */
export function BarList({
  rows,
  format = String,
  color = 'var(--series-1)',
  max: maxProp,
}: {
  rows: { label: string; value: number; note?: string }[]
  format?: (v: number) => string
  color?: string
  /** Scale bars against this (e.g. a total, to show shares) instead of the largest row. */
  max?: number
}) {
  const max = maxProp ?? Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="group">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium">{r.label}</span>
            <span className="font-semibold tabular">
              {format(r.value)}
              {r.note && <span className="ml-1 text-xs font-normal text-muted">{r.note}</span>}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
            <div className="h-full rounded-full transition-[width] duration-700 group-hover:brightness-110" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
