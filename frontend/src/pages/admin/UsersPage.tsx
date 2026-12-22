import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, EmptyState, ErrorState, LoadingState, PageHeader, SelectField, TextField } from '../../components/ui'
import { formatDateTime, humanize, roleTone } from '../../lib/format'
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
      <PageHeader title="Users" description="Find a user to change their roles, permissions or status." />

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <TextField
          label="Search"
          type="search"
          placeholder="Name or email"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <SelectField
          label="Role"
          value={role}
          onChange={(e) =>
            setParams((p) => {
              if (e.target.value) p.set('role', e.target.value)
              else p.delete('role')
              p.delete('page')
              return p
            })
          }
        >
          <option value="">All roles</option>
          {roles.data?.map((r) => (
            <option key={r.code} value={r.code}>
              {r.name}
            </option>
          ))}
        </SelectField>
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
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {users.data.items.map((u) => (
              <li key={u.id}>
                <Link
                  to={`/admin/users/${u.id}`}
                  className="flex flex-col gap-1 px-4 py-3 hover:bg-surface-2 sm:flex-row sm:items-center sm:gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {u.name}
                      {u.status === 'disabled' && (
                        <span className="ml-2">
                          <Badge tone="danger">Disabled</Badge>
                        </span>
                      )}
                    </p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {u.roles.length ? (
                      u.roles.map((r) => (
                        <Badge key={r} tone={roleTone(r)}>
                          {humanize(r)}
                        </Badge>
                      ))
                    ) : (
                      <Badge>No role</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted sm:w-40 sm:text-right">
                    <span className="sr-only">Last login: </span>
                    {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never logged in'}
                  </p>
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
