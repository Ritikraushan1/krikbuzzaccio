import { type FormEvent, type ReactNode, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import { Alert, Badge, Button, Card, CardTitle, ErrorState, FieldLegend, LoadingState, RequiredNote, SelectField, TextField } from '../../components/ui'
import { api, errorMessage } from '../../lib/api'
import { formatDateTime, humanize, localDateTimeInputValue, roleTone } from '../../lib/format'
import type { Role, User, UserAccess } from '../../lib/types'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { NotFoundPage } from '../NotFoundPage'
import { ConfirmButton } from './ConfirmButton'
import { useAdminMutation, usePermissionLabel, usePermissions, useRoles, useUserDetail } from './queries'

const isExpired = (iso: string | null) => !!iso && new Date(iso).getTime() <= Date.now()
const toIso = (local: string) => (local ? new Date(local).toISOString() : null)
const untilText = (iso: string | null) => (iso ? `${isExpired(iso) ? 'Expired' : 'Until'} ${formatDateTime(iso)}` : null)

export function UserDetailPage() {
  const id = Number(useParams().id)
  const detail = useUserDetail(id)
  useDocumentTitle(detail.data?.user.name ?? 'User')

  if (!Number.isInteger(id) || id <= 0) return <NotFoundPage />

  return (
    <>
      <Link to="/admin/users" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        ← All users
      </Link>
      {detail.isPending ? (
        <LoadingState label="Loading user…" />
      ) : detail.isError ? (
        <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
      ) : (
        <UserDetail user={detail.data.user} access={detail.data.access} />
      )}
    </>
  )
}

function UserDetail({ user, access }: { user: User; access: UserAccess }) {
  const { user: actor, can } = useAuth()
  const roles = useRoles()
  const label = usePermissionLabel()

  const actorIsSuper = !!actor?.roles.includes('super_admin')
  const targetIsSuper = user.roles.includes('super_admin')
  const isSelf = actor?.id === user.id
  // Mirrors the server's guards so we don't offer actions that would be refused.
  const canManage = can('user.manage') && !isSelf && (!targetIsSuper || actorIsSuper)
  const canGrant = (permissions: string[]) => actorIsSuper || permissions.every(can)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">{user.name}</h1>
        <p className="truncate text-sm text-muted">{user.email}</p>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge tone={user.status === 'active' ? 'primary' : 'danger'}>{humanize(user.status)}</Badge>
          Joined {formatDateTime(user.createdAt)}
        </p>
      </div>

      {!canManage && can('user.manage') && (
        <Alert tone="info">
          {isSelf ? 'You can’t change your own access. Ask another admin.' : 'Only a super admin can change a super admin.'}
        </Alert>
      )}

      <RolesCard
        userId={user.id}
        access={access}
        allRoles={roles.data ?? []}
        canManage={canManage}
        canAssign={(r) => (r.code !== 'super_admin' || actorIsSuper) && canGrant(r.permissions)}
      />

      <ExceptionsCard userId={user.id} access={access} canManage={canManage} canGrant={(p) => canGrant([p])} />

      <Card>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold">
            What they can do
            <span className="text-sm font-normal text-muted">{user.permissions.length} permissions</span>
          </summary>
          {user.permissions.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {user.permissions.map((p) => (
                <li key={p}>{label(p)}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Nothing. This user can only browse.</p>
          )}
        </details>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to={`/admin/audit?entityType=user&entityId=${user.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          View activity →
        </Link>
        {canManage && <StatusControl user={user} />}
      </div>
    </div>
  )
}

function StatusControl({ user }: { user: User }) {
  const next = user.status === 'active' ? 'disabled' : 'active'
  const mutation = useAdminMutation(() => api(`/api/admin/users/${user.id}/status`, { method: 'PATCH', body: { status: next } }))
  return (
    <div className="flex flex-col items-end gap-2">
      <ConfirmButton
        size="sm"
        variant={next === 'disabled' ? 'danger' : 'secondary'}
        confirmLabel={next === 'disabled' ? 'Yes, disable' : 'Yes, enable'}
        prompt={next === 'disabled' ? 'They’ll be signed out and blocked.' : undefined}
        loading={mutation.isPending}
        onConfirm={() => mutation.mutate(undefined)}
      >
        {next === 'disabled' ? 'Disable account' : 'Enable account'}
      </ConfirmButton>
      {mutation.isError && <Alert>{errorMessage(mutation.error)}</Alert>}
    </div>
  )
}

/** A form hidden behind an "Add …" button, so the page stays short until you need it. */
function AddPanel({ label, open, onOpen, children }: { label: string; open: boolean; onOpen: () => void; children: ReactNode }) {
  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={onOpen}>
        + {label}
      </Button>
    )
  }
  return <div className="rounded-lg border border-border bg-surface-2/50 p-3">{children}</div>
}

function RolesCard({
  userId,
  access,
  allRoles,
  canManage,
  canAssign,
}: {
  userId: number
  access: UserAccess
  allRoles: Role[]
  canManage: boolean
  canAssign: (role: Role) => boolean
}) {
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [success, setSuccess] = useState<string | null>(null)

  const assign = useAdminMutation((v: { role: string; expiresAt: string | null }) =>
    api(`/api/admin/users/${userId}/roles`, { method: 'POST', body: v }),
  )
  const revoke = useAdminMutation((code: string) => api(`/api/admin/users/${userId}/roles/${code}`, { method: 'DELETE' }))

  const held = new Set(access.roles.map((r) => r.role))
  const assignable = allRoles.filter((r) => canAssign(r) && !held.has(r.code))
  const canRevoke = (code: string) => {
    const r = allRoles.find((x) => x.code === code)
    return !!r && canAssign(r)
  }
  const close = () => {
    setOpen(false)
    setRole('')
    setExpiresAt('')
    assign.reset()
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!role) return
    assign.mutate(
      { role, expiresAt: toIso(expiresAt) },
      {
        onSuccess: () => {
          setSuccess(`${humanize(role)} role added.`)
          close()
        },
      },
    )
  }

  return (
    <Card>
      <CardTitle>Roles</CardTitle>
      {access.roles.length === 0 ? (
        <p className="text-sm text-muted">No roles.</p>
      ) : (
        <ul className="divide-y divide-border">
          {access.roles.map((r) => (
            <li key={r.role} className="flex min-h-12 items-center gap-2 py-1">
              <div className="min-w-0 flex-1">
                <Badge tone={isExpired(r.expiresAt) ? 'neutral' : roleTone(r.role)}>{humanize(r.role)}</Badge>
                {r.expiresAt && <span className="ml-2 text-xs text-muted">{untilText(r.expiresAt)}</span>}
              </div>
              {canManage && canRevoke(r.role) && (
                <ConfirmButton
                  size="sm"
                  variant="ghost"
                  confirmLabel="Remove"
                  loading={revoke.isPending && revoke.variables === r.role}
                  onConfirm={() => revoke.mutate(r.role)}
                >
                  Remove<span className="sr-only"> {humanize(r.role)} role</span>
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {revoke.isError && <div className="mt-2"><Alert>{errorMessage(revoke.error)}</Alert></div>}
      {success && !open && <div className="mt-2"><Alert tone="success">{success}</Alert></div>}

      {canManage && assignable.length > 0 && (
        <div className="mt-3">
          <AddPanel label="Add role" open={open} onOpen={() => { setSuccess(null); setOpen(true) }}>
            <form onSubmit={onSubmit} className="flex flex-col gap-3">
              <RequiredNote />
              {assign.isError && <Alert>{errorMessage(assign.error)}</Alert>}
              <SelectField label="Role" value={role} onChange={(e) => setRole(e.target.value)} required>
                <option value="">Choose a role…</option>
                {assignable.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </SelectField>
              <TextField
                label="Until"
                optional
                type="datetime-local"
                min={localDateTimeInputValue()}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                hint="Leave empty to keep it"
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={!role} loading={assign.isPending}>
                  Add role
                </Button>
                <Button variant="ghost" onClick={close}>
                  Cancel
                </Button>
              </div>
            </form>
          </AddPanel>
        </div>
      )}
    </Card>
  )
}

/** Per-user permission overrides in plain words: "Give access" adds one, "Block access" removes one. */
function ExceptionsCard({
  userId,
  access,
  canManage,
  canGrant,
}: {
  userId: number
  access: UserAccess
  canManage: boolean
  canGrant: (permission: string) => boolean
}) {
  const permissions = usePermissions()
  const label = usePermissionLabel()
  const [open, setOpen] = useState(false)
  const [permission, setPermission] = useState('')
  const [effect, setEffect] = useState<'allow' | 'deny'>('deny')
  const [reason, setReason] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [reasonError, setReasonError] = useState<string>()
  const [success, setSuccess] = useState<string | null>(null)

  const save = useAdminMutation((v: { permission: string; effect: string; reason: string; expiresAt: string | null }) =>
    api(`/api/admin/users/${userId}/permissions/${v.permission}`, {
      method: 'PUT',
      body: { effect: v.effect, reason: v.reason, expiresAt: v.expiresAt },
    }),
  )
  const remove = useAdminMutation((code: string) => api(`/api/admin/users/${userId}/permissions/${code}`, { method: 'DELETE' }))

  const close = () => {
    setOpen(false)
    setPermission('')
    setReason('')
    setExpiresAt('')
    setReasonError(undefined)
    save.reset()
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!reason.trim()) {
      setReasonError('Add a short reason. It’s saved in the activity log.')
      return
    }
    setReasonError(undefined)
    save.mutate(
      { permission, effect, reason: reason.trim(), expiresAt: toIso(expiresAt) },
      {
        onSuccess: () => {
          setSuccess('Exception saved.')
          close()
        },
      },
    )
  }

  // Read-only viewers don't need an empty card.
  if (!canManage && access.overrides.length === 0) return null

  return (
    <Card>
      <CardTitle>Exceptions</CardTitle>
      {access.overrides.length === 0 ? (
        <p className="text-sm text-muted">None. This user gets exactly what their roles give.</p>
      ) : (
        <ul className="divide-y divide-border">
          {access.overrides.map((o) => (
            <li key={o.permission} className="flex items-start gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <Badge tone={o.effect === 'allow' ? 'primary' : 'danger'}>{o.effect === 'allow' ? 'Given' : 'Blocked'}</Badge>{' '}
                  {label(o.permission)}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  “{o.reason}”{o.expiresAt && ` · ${untilText(o.expiresAt)}`}
                </p>
              </div>
              {canManage && canGrant(o.permission) && (
                <ConfirmButton
                  size="sm"
                  variant="ghost"
                  confirmLabel="Remove"
                  loading={remove.isPending && remove.variables === o.permission}
                  onConfirm={() => remove.mutate(o.permission)}
                >
                  Remove<span className="sr-only"> exception for {label(o.permission)}</span>
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <div className="mt-2"><Alert>{errorMessage(remove.error)}</Alert></div>}
      {success && !open && <div className="mt-2"><Alert tone="success">{success}</Alert></div>}

      {canManage && (
        <div className="mt-3">
          <AddPanel label="Add exception" open={open} onOpen={() => { setSuccess(null); setOpen(true) }}>
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
              <RequiredNote />
              {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
              <fieldset aria-required="true">
                <FieldLegend required>Do what?</FieldLegend>
                <div className="grid grid-cols-2 gap-2">
                  {(['deny', 'allow'] as const).map((value) => (
                    <label
                      key={value}
                      className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${effect === value ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface'}`}
                    >
                      <input
                        type="radio"
                        name={`effect-${userId}`}
                        value={value}
                        checked={effect === value}
                        onChange={() => setEffect(value)}
                        className="sr-only"
                      />
                      {value === 'allow' ? 'Give access' : 'Block access'}
                    </label>
                  ))}
                </div>
              </fieldset>
              <SelectField label="To" value={permission} onChange={(e) => setPermission(e.target.value)} required>
                <option value="">Choose…</option>
                {permissions.data
                  ?.filter((p) => canGrant(p.code))
                  .map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.description}
                    </option>
                  ))}
              </SelectField>
              <TextField
                label="Reason"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                error={reasonError}
                placeholder="e.g. Abusive messages in chat"
              />
              <TextField
                label="Until"
                optional
                type="datetime-local"
                min={localDateTimeInputValue()}
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                hint="Leave empty to keep it"
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={!permission} loading={save.isPending}>
                  Save
                </Button>
                <Button variant="ghost" onClick={close}>
                  Cancel
                </Button>
              </div>
            </form>
          </AddPanel>
        </div>
      )}
    </Card>
  )
}
