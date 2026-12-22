import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import { cx } from '../../lib/cx'
import { Icon, type IconName } from '../../components/Icon'
import { MANAGERS, managerById } from './matches/store'
import { useConsole } from './console'
import { useMyMatches } from './manager/useMyMatches'
import { visibleItems } from './nav'

interface Result {
  id: string
  group: 'Pages' | 'Matches' | 'Managers'
  label: string
  hint: string
  icon: IconName
  to: string
}

/** Header search: pages, matches and managers. ⌘K / Ctrl+K focuses it from anywhere in the console. */
export function GlobalSearch() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const { nav, base, area } = useConsole()
  const { mine: matches } = useMyMatches()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const results = useMemo<Result[]>(() => {
    const q = query.trim().toLowerCase()
    const hit = (...parts: (string | undefined)[]) => !q || parts.some((p) => p?.toLowerCase().includes(q))
    const pages: Result[] = visibleItems(nav, can).filter((n) => hit(n.label, n.keywords)).map((n) => ({
      id: `page:${n.to}`,
      group: 'Pages',
      label: n.label,
      hint: 'Go to page',
      icon: n.icon,
      to: n.to,
    }))
    const found: Result[] = !q
      ? []
      : [
          ...matches
            .filter((m) => hit(m.teamA, m.teamB, m.venue, m.id))
            .slice(0, 5)
            .map<Result>((m) => ({
              id: `match:${m.id}`,
              group: 'Matches',
              label: `${m.teamA} vs ${m.teamB}`,
              hint: `${m.status === 'live' ? 'Live' : m.status === 'scheduled' ? 'Scheduled' : 'Completed'} · ${managerById(m.managerId)?.name ?? 'No manager'}`,
              icon: 'matches',
              to: `${base}/matches/${m.id}`,
            })),
          ...(area === 'admin' ? MANAGERS : []).filter((m) => hit(m.name, m.email))
            .slice(0, 3)
            .map<Result>((m) => ({ id: `mgr:${m.id}`, group: 'Managers', label: m.name, hint: m.email, icon: 'managers', to: `/admin/managers?focus=${m.id}` })),
        ]
    return [...pages, ...found]
  }, [query, matches, can, nav, base, area])

  const go = (r: Result) => {
    navigate(r.to)
    setQuery('')
    setActive(0)
    setOpen(false)
    inputRef.current?.blur()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') setActive((i) => Math.min(results.length - 1, i + 1))
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1))
    else if (e.key === 'Enter' && results[active]) go(results[active])
    else if (e.key === 'Escape') {
      setQuery('')
      setOpen(false)
      inputRef.current?.blur()
    } else return
    e.preventDefault()
  }

  const showList = open && results.length > 0
  let lastGroup = ''

  return (
    <div className="relative w-full max-w-xl">
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Search the console"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        placeholder={area === 'admin' ? 'Search matches, managers, pages…' : 'Search your matches and pages…'}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => {
          setActive(0)
          setOpen(true)
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        className="min-h-11 w-full rounded-xl border border-border bg-surface-2 pr-14 pl-9 text-sm placeholder:text-muted focus:border-primary focus:bg-surface focus:outline-none"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded-md border border-border bg-surface px-1.5 py-0.5 text-[11px] font-medium text-muted sm:block">⌘K</kbd>

      {showList && (
        <ul id={listId} role="listbox" aria-label="Search results" className="absolute inset-x-0 top-full z-40 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-2xl">
          {results.map((r, i) => {
            const header = r.group !== lastGroup ? r.group : null
            lastGroup = r.group
            return (
              <li key={r.id} role="presentation">
                {header && <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{header}</p>}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(r)}
                  onMouseEnter={() => setActive(i)}
                  className={cx('flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2', i === active && 'bg-primary-soft')}
                >
                  <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg', i === active ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
                    <Icon name={r.icon} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{r.label}</span>
                    <span className="block truncate text-xs text-muted">{r.hint}</span>
                  </span>
                  {i === active && <Icon name="chevron" className="size-4 text-primary" />}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {open && query.trim() && results.length === 0 && (
        <p className="absolute inset-x-0 top-full z-40 mt-2 rounded-2xl border border-border bg-surface p-4 text-center text-sm text-muted shadow-2xl">No matches for “{query.trim()}”.</p>
      )}
    </div>
  )
}
