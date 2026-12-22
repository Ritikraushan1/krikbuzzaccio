import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, EmptyState, ErrorState, LoadingState, TextField } from '../../components/ui'
import { cx } from '../../lib/cx'
import { Icon } from '../../components/Icon'
import { relativeTime } from './time'
import { humanize, roleTone } from '../../lib/format'
import { ConsoleHeader, PersonAvatar } from './ui'

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useRoles, useUsers } from './queries'

const PAGE_SIZE = 20

export function UsersPage() {
  useDocumentTitle('Users')
  // Filters live in the URL so a filtered view can be shared or bookmarked.
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const role = params.get('role') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [searchInput, setSearchInput] = useState(search)
  // URL changed from outside the box (sidebar link, back button): show what the URL says.
  const [urlSearch, setUrlSearch] = useState(search)
  if (urlSearch !== search) {
    setUrlSearch(search)
    if (search !== searchInput.trim()) setSearchInput(search)
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() === search) return
      setParams((p) => {
        if (searchInput.trim()) p.set('q', searchInput.trim())
        else p.delete('q')
        p.delete('page')
        return p
      }, { replace: true })
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput, search, setParams])

  const roles = useRoles()
  const users = useUsers({ search, role, offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE })
  const total = users.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const setPage = (n: number) =>
    setParams((p) => {
      p.set('page', String(n))
      return p
    })

  return (
    <>
      <ConsoleHeader
        eyebrow="Community" title="Users" description="Find a user to change their roles, permissions or status." />

      <div className="mb-4 flex flex-col gap-3">
        <TextField
          label="Search"
          type="search"
          placeholder="Name or email"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <div role="group" aria-label="Filter by role" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {[{ code: '', name: 'Everyone', userCount: undefined as number | undefined }, ...(roles.data ?? [])].map((r) => {
            const on = role === r.code
            return (
              <button
                key={r.code || 'all'}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setParams((p) => {
                    if (r.code) p.set('role', r.code)
                    else p.delete('role')
                    p.delete('page')
                    return p
                  })
                }
                className={cx(
                  'flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium',
                  on ? 'border-primary bg-primary text-primary-fg' : 'border-border bg-surface hover:border-primary/50',
                )}
              >
                {r.name}
                {r.userCount !== undefined && <span className={cx('text-xs tabular', on ? 'text-primary-fg/80' : 'text-muted')}>{compact.format(r.userCount)}</span>}
              </button>
            )
          })}
        </div>
      </div>

      {users.isPending ? (
        <LoadingState label="Loading users…" />
      ) : users.isError ? (
        <ErrorState error={users.error} onRetry={() => users.refetch()} />
      ) : users.data.items.length === 0 ? (
        <EmptyState title="No users found">
          {search || role ? 'Try a different search or role filter.' : 'Users appear here once they sign up.'}
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted" aria-live="polite">
            {total} {total === 1 ? 'user' : 'users'}
            {users.isFetching && ' · updating…'}
          </p>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            {users.data.items.map((u) => (
              <li key={u.id}>
                <Link to={`/admin/users/${u.id}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-surface-2 sm:gap-4">
                  <span className="relative">
                    <PersonAvatar name={u.name} className="size-10 text-sm" />
                    <span
                      aria-hidden="true"
                      className={cx('absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-surface', u.status === 'disabled' ? 'bg-danger' : 'bg-primary')}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate font-medium">
                      {u.name}
                      {u.status === 'disabled' && <Badge tone="danger">Disabled</Badge>}
                    </p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                  </div>
                  <div className="hidden flex-wrap justify-end gap-1 md:flex">
                    {u.roles.filter((r) => r !== 'fan' || u.roles.length === 1).map((r) => (
                      <Badge key={r} tone={roleTone(r)}>
                        {humanize(r)}
                      </Badge>
                    ))}
                  </div>
                  <p className="hidden w-32 text-right text-xs text-muted sm:block">
                    <span className="sr-only">Last seen: </span>
                    {u.lastLoginAt ? relativeTime(u.lastLoginAt) : 'Never signed in'}
                  </p>
                  <Icon name="chevron" className="size-4 shrink-0 text-muted group-hover:text-primary" />
                </Link>
              </li>
            ))}
          </ul>

          {pages > 1 && (
            <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span className="text-sm text-muted">
                Page {page} of {pages}
              </span>
              <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </nav>
          )}
        </>
      )}
    </>
  )
}
