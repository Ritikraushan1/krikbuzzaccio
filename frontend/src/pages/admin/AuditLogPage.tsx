import { Link, useSearchParams } from 'react-router'
import { Badge, Button, EmptyState, ErrorState, LoadingState, SelectField } from '../../components/ui'
import { formatDateTime } from '../../lib/format'
import type { AuditLogEntry } from '../../lib/types'
import { cx } from '../../lib/cx'
import { Icon, type IconName } from '../../components/Icon'
import { ConsoleHeader } from './ui'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { useAuditLogs } from './queries'

const ACTIONS: { value: string; label: string }[] = [
  { value: 'auth.signup', label: 'Sign-up' },
  { value: 'auth.login.success', label: 'Login' },
  { value: 'auth.login.failed', label: 'Failed login' },
  { value: 'auth.logout_all', label: 'Signed out everywhere' },
  { value: 'user.role.assign', label: 'Role assigned' },
  { value: 'user.role.revoke', label: 'Role removed' },
  { value: 'user.permission.allow', label: 'Permission allowed' },
  { value: 'user.permission.deny', label: 'Permission denied' },
  { value: 'user.permission.remove', label: 'Override removed' },
  { value: 'user.status.change', label: 'Account status changed' },
  { value: 'role.create', label: 'Role created' },
  { value: 'role.update', label: 'Role edited' },
  { value: 'role.permissions.set', label: 'Role permissions changed' },
  { value: 'role.delete', label: 'Role deleted' },
  { value: 'system.super_admin.bootstrap', label: 'Super admin bootstrapped' },
]
const actionLabel = (a: string) => ACTIONS.find((x) => x.value === a)?.label ?? a

function actionIcon(action: string): IconName {
  if (action === 'auth.signup') return 'signup'
  if (action.startsWith('auth.login.failed')) return 'alert'
  if (action.startsWith('auth.login')) return 'login'
  if (action.startsWith('auth.logout')) return 'logout'
  if (action.endsWith('.deny')) return 'denied'
  if (action === 'user.status.change') return 'ban'
  if (action.startsWith('role.')) return 'roles'
  return 'usercog'
}

const iconTone = { danger: 'bg-danger-soft text-danger', neutral: 'bg-surface-2 text-muted', info: 'bg-info-soft text-info', warning: 'bg-warning-soft text-warning' }

function actionTone(action: string): keyof typeof iconTone {
  if (action.endsWith('.failed') || action.endsWith('.deny') || action.endsWith('.delete') || action.endsWith('.revoke')) return 'danger'
  if (action.startsWith('auth.')) return 'neutral'
  if (action.startsWith('role.')) return 'info'
  return 'warning'
}

export function AuditLogPage() {
  useDocumentTitle('Activity')
  const [params, setParams] = useSearchParams()
  const filters = {
    action: params.get('action') ?? '',
    entityType: params.get('entityType') ?? '',
    entityId: params.get('entityId') ?? '',
  }
  const logs = useAuditLogs(filters)
  const items = logs.data?.pages.flatMap((p) => p.items) ?? []
  // Read before the status branches below narrow `logs` (a failed "load more" keeps the loaded pages).
  const loadMoreError = logs.isFetchNextPageError ? logs.error : null

  const setFilter = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      if (key === 'entityType') p.delete('entityId')
      return p
    })

  return (
    <>
      <ConsoleHeader
        eyebrow="Access" title="Activity" description="Every sign-in and access change, newest first. Entries can’t be edited." />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <SelectField label="What" value={filters.action} onChange={(e) => setFilter('action', e.target.value)}>
          <option value="">Everything</option>
          {ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </SelectField>
        <SelectField label="About" value={filters.entityType} onChange={(e) => setFilter('entityType', e.target.value)}>
          <option value="">Anything</option>
          <option value="user">Users</option>
          <option value="role">Roles</option>
        </SelectField>
      </div>
      {filters.entityId && (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          Showing entries for {filters.entityType || 'entity'} <code>{filters.entityId}</code>
          <Button size="sm" variant="ghost" onClick={() => setFilter('entityId', '')}>
            Clear
          </Button>
        </p>
      )}

      {logs.isPending ? (
        <LoadingState label="Loading audit log…" />
      ) : logs.isError ? (
        <ErrorState error={logs.error} onRetry={() => logs.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="No entries">Nothing matches these filters yet.</EmptyState>
      ) : (
        <>
          <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
            {items.map((entry) => (
              <AuditRow key={entry.id} entry={entry} />
            ))}
          </ol>
          <div className="mt-4 flex justify-center">
            {logs.hasNextPage ? (
              <Button variant="secondary" loading={logs.isFetchingNextPage} onClick={() => logs.fetchNextPage()}>
                Load older entries
              </Button>
            ) : (
              <p className="text-sm text-muted">That’s everything.</p>
            )}
          </div>
          {loadMoreError && <ErrorState error={loadMoreError} title="Couldn’t load more" />}
        </>
      )}
    </>
  )
}

function AuditRow({ entry }: { entry: AuditLogEntry }) {
  const client = [entry.ip && `IP ${entry.ip}`, entry.userAgent].filter(Boolean).join(' · ')
  const hasDetail = entry.before != null || entry.after != null || Object.keys(entry.metadata ?? {}).length > 0 || !!client
  return (
    <li className="flex gap-3 px-4 py-3">
      <span aria-hidden="true" className={cx('grid size-9 shrink-0 place-items-center rounded-full', iconTone[actionTone(entry.action)])}>
        <Icon name={actionIcon(entry.action)} className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={actionTone(entry.action)}>{actionLabel(entry.action)}</Badge>
        <time dateTime={entry.createdAt} className="text-xs text-muted">
          {formatDateTime(entry.createdAt)}
        </time>
      </div>
      <p className="mt-1 text-sm break-words">
        <span className="font-medium">{entry.actorEmail ?? (entry.actorUserId ? `User #${entry.actorUserId}` : 'System / signed out')}</span>
        {entry.entityId && (
          <>
            {' → '}
            {entry.entityType === 'user' ? (
              <Link to={`/admin/users/${entry.entityId}`} className="text-primary hover:underline">
                user #{entry.entityId}
              </Link>
            ) : (
              <span>
                {entry.entityType} <code>{entry.entityId}</code>
              </span>
            )}
          </>
        )}
      </p>
      {hasDetail && (
        <details className="mt-1">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">Details</summary>
          {client && <p className="mt-1 text-xs break-words text-muted">{client}</p>}
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {entry.before != null && <JsonBlock label="Before" value={entry.before} />}
            {entry.after != null && <JsonBlock label="After" value={entry.after} />}
            {Object.keys(entry.metadata ?? {}).length > 0 && <JsonBlock label="Extra" value={entry.metadata} />}
          </div>
        </details>
      )}
      </div>
    </li>
  )
}

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-semibold text-muted">{label}</p>
      <pre className="max-h-64 overflow-auto rounded-lg bg-surface-2 p-2 text-xs">{value == null ? '—' : JSON.stringify(value, null, 2)}</pre>
    </div>
  )
}
