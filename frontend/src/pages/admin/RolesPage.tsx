import { type FormEvent, useId, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/auth-context'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FieldMark,
  LoadingState,
  RequiredNote,
  TextAreaField,
  TextField,
} from '../../components/ui'
import { api, errorMessage, fieldErrorsFrom } from '../../lib/api'
import { roleTone } from '../../lib/format'
import type { Permission, Role } from '../../lib/types'
import { ConsoleHeader } from './ui'
import { cx } from '../../lib/cx'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { ConfirmButton } from './ConfirmButton'
import { useAdminMutation, usePermissionLabel, usePermissions, useRoles } from './queries'

export function RolesPage() {
  useDocumentTitle('Roles')
  const { can } = useAuth()
  const roles = useRoles()
  const permissions = usePermissions()
  const [creating, setCreating] = useState(false)
  const canManage = can('role.manage')

  return (
    <>
      <ConsoleHeader
        eyebrow="Access"
        title="Roles"
        description="Each role is a set of things a user can do."
        actions={
          canManage &&
          !creating && (
            <Button size="sm" onClick={() => setCreating(true)}>
              + New role
            </Button>
          )
        }
      />

      {creating && permissions.data && (
        <div className="mb-4">
          <CreateRoleForm permissions={permissions.data} onDone={() => setCreating(false)} />
        </div>
      )}

      {roles.isPending || permissions.isPending ? (
        <LoadingState label="Loading roles…" />
      ) : roles.isError || permissions.isError ? (
        <ErrorState
          error={roles.error ?? permissions.error}
          onRetry={() => {
            void roles.refetch()
            void permissions.refetch()
          }}
        />
      ) : roles.data.length === 0 ? (
        <EmptyState title="No roles yet" />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {roles.data.map((role) => (
            <li key={role.code}>
              <RoleCard role={role} permissions={permissions.data} canManage={canManage} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function RoleCard({ role, permissions, canManage }: { role: Role; permissions: Permission[]; canManage: boolean }) {
  const [editing, setEditing] = useState(false)
  const label = usePermissionLabel()
  const remove = useAdminMutation(() => api(`/api/admin/roles/${role.code}`, { method: 'DELETE' }))
  const editable = canManage && role.code !== 'super_admin'
  const isSuper = role.code === 'super_admin'

  return (
    <Card className="h-full rounded-2xl shadow-sm">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Badge tone={roleTone(role.code)}>{role.name}</Badge>
        <Link to={`/admin/users?role=${role.code}`} className="ml-auto text-sm font-normal text-primary hover:underline">
          {role.userCount} {role.userCount === 1 ? 'user' : 'users'}
        </Link>
      </h2>
      {role.description && <p className="mt-2 text-sm text-muted">{role.description}</p>}
      {/* How much of the permission set this role covers, grouped by area. */}
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs text-muted">
          <span>Access</span>
          <span className="tabular">
            {isSuper ? permissions.length : role.permissions.length} of {permissions.length}
          </span>
        </div>
        <div className="flex gap-0.5" role="img" aria-label={`${isSuper ? permissions.length : role.permissions.length} of ${permissions.length} permissions`}>
          {permissions.map((p) => (
            <span key={p.code} title={p.code} className={cx('h-2 flex-1 rounded-sm', isSuper || role.permissions.includes(p.code) ? 'bg-primary' : 'bg-surface-2')} />
          ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-1">
          {[...new Set(permissions.map((p) => p.resource))].map((res) => {
            const has = permissions.filter((p) => p.resource === res && (isSuper || role.permissions.includes(p.code))).length
            return (
              <li key={res} className={cx('rounded-full px-2 py-0.5 text-[11px] font-medium', has ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-muted line-through')}>
                {res}
              </li>
            )
          })}
        </ul>
      </div>

      {editing ? (
        <EditPermissionsForm role={role} permissions={permissions} onDone={() => setEditing(false)} />
      ) : (
        <details className="mt-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">
            {isSuper ? 'Can do everything' : `${role.permissions.length} permissions`}
          </summary>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
            {(isSuper ? permissions.map((p) => p.code) : role.permissions).map((p) => (
              <li key={p}>{label(p)}</li>
            ))}
          </ul>
        </details>
      )}

      {editable && !editing && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Edit<span className="sr-only"> {role.name} permissions</span>
          </Button>
          {!role.isSystem && (
            <ConfirmButton
              size="sm"
              confirmLabel="Delete role"
              prompt={role.userCount ? `${role.userCount} user(s) will lose it.` : undefined}
              loading={remove.isPending}
              onConfirm={() => remove.mutate(undefined)}
            >
              Delete<span className="sr-only"> {role.name}</span>
            </ConfirmButton>
          )}
        </div>
      )}
      {remove.isError && <div className="mt-3"><Alert>{errorMessage(remove.error)}</Alert></div>}
    </Card>
  )
}

/** Checkbox grid grouped by resource. Only permissions the current user holds are selectable. */
function PermissionPicker({
  permissions,
  selected,
  onChange,
}: {
  permissions: Permission[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
}) {
  const { user, can } = useAuth()
  const isSuper = !!user?.roles.includes('super_admin')
  const groups = useMemo(() => {
    const map = new Map<string, Permission[]>()
    for (const p of permissions) map.set(p.resource, [...(map.get(p.resource) ?? []), p])
    return [...map.entries()]
  }, [permissions])
  const baseId = useId()

  const toggle = (code: string) => {
    const next = new Set(selected)
    if (next.has(code)) next.delete(code)
    else next.add(code)
    onChange(next)
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {groups.map(([resource, perms]) => (
        <fieldset key={resource} className="rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold capitalize">{resource}</legend>
          {perms.map((p) => {
            const id = `${baseId}-${p.code}`
            const allowed = isSuper || can(p.code)
            return (
              <div key={p.code} className="flex items-start gap-2 py-1">
                <input
                  id={id}
                  type="checkbox"
                  className="mt-0.5 size-5 accent-primary"
                  checked={selected.has(p.code)}
                  disabled={!allowed}
                  onChange={() => toggle(p.code)}
                />
                <label htmlFor={id} className={`text-sm ${allowed ? '' : 'text-muted'}`}>
                  {p.description}
                </label>
              </div>
            )
          })}
        </fieldset>
      ))}
    </div>
  )
}

function EditPermissionsForm({ role, permissions, onDone }: { role: Role; permissions: Permission[]; onDone: () => void }) {
  const [selected, setSelected] = useState(() => new Set(role.permissions))
  const save = useAdminMutation((codes: string[]) =>
    api(`/api/admin/roles/${role.code}/permissions`, { method: 'PUT', body: { permissions: codes } }),
  )

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    save.mutate([...selected], { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
      {save.isError && <Alert>{errorMessage(save.error)}</Alert>}
      <PermissionPicker permissions={permissions} selected={selected} onChange={setSelected} />
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending}>
          Save permissions
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

/** "Guest Commentator" → "guest_commentator" (the API's role code). */
const toCode = (name: string) =>
  name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'r_$1').slice(0, 50)

function CreateRoleForm({ permissions, onDone }: { permissions: Permission[]; onDone: () => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [nameError, setNameError] = useState<string>()
  const create = useAdminMutation((body: object) => api('/api/admin/roles', { method: 'POST', body }))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const code = toCode(name)
    if (code.length < 2) {
      setNameError('Give the role a name, like “Guest Commentator”')
      return
    }
    setNameError(undefined)
    create.mutate(
      { code, name: name.trim(), description: description.trim(), permissions: [...selected] },
      {
        onSuccess: onDone,
        onError: (err) => {
          const fields = fieldErrorsFrom(err)
          if (fields.code || fields.name) setNameError(fields.name ?? fields.code)
        },
      },
    )
  }

  return (
    <Card>
      <h2 className="mb-3 text-base font-semibold">New role</h2>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        <RequiredNote />
        {create.isError && <Alert>{errorMessage(create.error)}</Alert>}
        <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={nameError} maxLength={60} />
        <TextAreaField label="What is it for?" optional value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
        <p className="text-sm font-medium">
          Can do
          <FieldMark optional />
        </p>
        <PermissionPicker permissions={permissions} selected={selected} onChange={setSelected} />
        <div className="flex gap-2">
          <Button type="submit" loading={create.isPending}>
            Create role
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  )
}
