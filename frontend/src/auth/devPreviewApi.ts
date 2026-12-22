// DEV ONLY: canned admin API responses for the UI preview (backend stopped).
// Loaded with a dynamic import inside an `import.meta.env.DEV` branch, so it never ships.
// Reads return sample data; writes are refused with a clear message instead of pretending to save.

import { ApiError } from '../lib/api'
import type { AuditLogEntry, Permission, Role, User, UserAccess, UserListItem } from '../lib/types'

const PERMISSIONS: Permission[] = [
  ['match.create', 'Add a new match'],
  ['match.update', 'Edit match details and status'],
  ['match.delete', 'Delete a match'],
  ['match.simulate', 'Start/stop/control the ball simulator'],
  ['commentary.write', 'Post manual commentary on a ball'],
  ['commentary.edit', 'Edit or remove commentary (including AI lines)'],
  ['prediction.create', 'Predict the runs bucket for an over'],
  ['chat.post', 'Post in fan chat'],
  ['chat.moderate', 'Delete chat messages and mute fans'],
  ['ask.use', 'Use "Ask the match"'],
  ['user.read', 'View users and their access'],
  ['user.manage', 'Assign roles, grant/deny permissions, disable users'],
  ['role.read', 'View roles and permissions'],
  ['role.manage', 'Create, edit and delete roles and their permissions'],
  ['audit.read', 'View audit logs'],
].map(([code, description]) => {
  const [resource, action] = code.split('.')
  return { code, resource, action, description }
})

const ALL = PERMISSIONS.map((p) => p.code)
const FAN = ['prediction.create', 'chat.post', 'ask.use']

const ROLE_DEFS: Omit<Role, 'id' | 'userCount'>[] = [
  { code: 'super_admin', name: 'Super Admin', description: 'Full access, including role management', rank: 100, isSystem: true, permissions: ALL },
  { code: 'admin', name: 'Admin', description: 'Runs the platform: matches, users, moderation', rank: 80, isSystem: true, permissions: ALL.filter((p) => p !== 'role.manage') },
  { code: 'match_manager', name: 'Match Manager', description: 'Adds and runs matches', rank: 60, isSystem: true, permissions: ['match.create', 'match.update', 'match.simulate', ...FAN] },
  { code: 'commentator', name: 'Commentator', description: 'Writes and edits match commentary', rank: 40, isSystem: true, permissions: ['commentary.write', 'commentary.edit', ...FAN] },
  { code: 'fan', name: 'Fan', description: 'Default role for every sign-up', rank: 10, isSystem: true, permissions: FAN },
]

const FIRST = ['Aarav', 'Priya', 'Kabir', 'Meera', 'Rohan', 'Ananya', 'Ishaan', 'Zoya', 'Vikram', 'Diya', 'Arjun', 'Sara', 'Neel', 'Tara', 'Dev', 'Kiara', 'Yash', 'Aisha', 'Reyansh', 'Myra']
const LAST = ['Sharma', 'Patel', 'Khan', 'Iyer', 'Reddy', 'Gupta', 'Singh', 'Das', 'Menon', 'Bose']
const day = 86_400_000
const now = Date.now()

const STAFF: [string, string, string][] = [
  ['Preview Admin', 'preview@krikbuzz.local', 'super_admin'],
  ['Neha Kapoor', 'neha@krikbuzz.local', 'admin'],
  ['Aditi Rao', 'aditi@krikbuzz.local', 'match_manager'],
  ['Farhan Sheikh', 'farhan@krikbuzz.local', 'match_manager'],
  ['Karthik Iyer', 'karthik@krikbuzz.local', 'match_manager'],
  ['Harsha B.', 'harsha@krikbuzz.local', 'commentator'],
  ['Ravi S.', 'ravi@krikbuzz.local', 'commentator'],
]

const USERS: UserListItem[] = [
  ...STAFF.map(([name, email, role], i) => ({
    id: i + 1,
    name,
    email,
    status: 'active' as const,
    roles: role === 'fan' ? ['fan'] : [role, 'fan'],
    lastLoginAt: new Date(now - i * 3_600_000).toISOString(),
    createdAt: new Date(now - (300 - i * 20) * day).toISOString(),
  })),
  ...Array.from({ length: 41 }, (_, i) => {
    const first = FIRST[i % FIRST.length]
    const last = LAST[(i * 7) % LAST.length]
    return {
      id: 100 + i,
      name: `${first} ${last}`,
      email: `${first}.${last}${i}@example.com`.toLowerCase(),
      status: (i % 17 === 5 ? 'disabled' : 'active') as 'active' | 'disabled',
      roles: ['fan'],
      lastLoginAt: i % 9 === 0 ? null : new Date(now - i * 5_400_000).toISOString(),
      createdAt: new Date(now - i * 2.3 * day).toISOString(),
    }
  }),
]

const ROLES: Role[] = ROLE_DEFS.map((r, i) => ({ ...r, id: i + 1, userCount: USERS.filter((u) => u.roles.includes(r.code)).length + (r.code === 'fan' ? 48_163 : 0) }))

const ACTIONS: [string, string, (u: UserListItem) => object | null][] = [
  ['auth.signup', 'user', () => null],
  ['auth.login.success', 'user', () => null],
  ['auth.login.failed', 'user', () => null],
  ['user.role.assign', 'user', () => ({ role: 'commentator' })],
  ['user.status.change', 'user', () => ({ status: 'disabled' })],
  ['user.permission.deny', 'user', () => ({ permission: 'chat.post', reason: 'Repeated abuse in chat' })],
  ['role.update', 'role', () => ({ permissions: ['commentary.write', 'commentary.edit'] })],
]

const AUDIT: AuditLogEntry[] = Array.from({ length: 60 }, (_, i) => {
  const [action, entityType, after] = ACTIONS[(i * 5) % ACTIONS.length]
  const target = USERS[(i * 3) % USERS.length]
  const actor = action.startsWith('auth') ? target : USERS[i % 2]
  return {
    id: 1000 - i,
    actorUserId: action === 'auth.login.failed' ? null : actor.id,
    actorEmail: action === 'auth.login.failed' ? null : actor.email,
    action,
    entityType,
    entityId: entityType === 'role' ? 'commentator' : String(target.id),
    before: action === 'user.status.change' ? { status: 'active' } : null,
    after: after(target),
    metadata: action === 'auth.login.failed' ? { email: target.email } : {},
    ip: `103.21.${(i * 7) % 255}.${(i * 13) % 255}`,
    userAgent: i % 3 ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_2)',
    requestId: `req_${(9_000_000 + i * 7919).toString(36)}`,
    createdAt: new Date(now - i * 23 * 60_000).toISOString(),
  }
})

function toUser(u: UserListItem): User {
  const perms = new Set(u.roles.flatMap((r) => ROLES.find((x) => x.code === r)?.permissions ?? []))
  const role = [...u.roles].sort((a, b) => (ROLES.find((x) => x.code === b)?.rank ?? 0) - (ROLES.find((x) => x.code === a)?.rank ?? 0))[0] ?? null
  return { id: u.id, email: u.email, name: u.name, role, roles: u.roles, permissions: [...perms], status: u.status, createdAt: u.createdAt }
}

export async function previewApi(path: string, method: string): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 250)) // a little latency so loading states show
  if (method !== 'GET') throw new ApiError(503, 'preview', 'This is a UI preview with sample data. Start the backend to save changes.')

  const url = new URL(path, 'http://preview')
  const q = url.searchParams
  const p = url.pathname

  if (p === '/api/admin/permissions') return { permissions: PERMISSIONS }
  if (p === '/api/admin/roles') return { roles: ROLES }
  if (p === '/api/admin/users') {
    const search = (q.get('search') ?? '').toLowerCase()
    const role = q.get('role')
    const items = USERS.filter((u) => (!search || `${u.name} ${u.email}`.toLowerCase().includes(search)) && (!role || u.roles.includes(role)))
    const offset = Number(q.get('offset') ?? 0)
    const limit = Number(q.get('limit') ?? 20)
    return { total: items.length, items: items.slice(offset, offset + limit) }
  }
  const userMatch = p.match(/^\/api\/admin\/users\/(\d+)$/)
  if (userMatch) {
    const u = USERS.find((x) => x.id === Number(userMatch[1]))
    if (!u) throw new ApiError(404, 'not_found', 'User not found')
    const access: UserAccess = {
      roles: u.roles.map((r) => ({ role: r, expiresAt: null, assignedBy: r === 'fan' ? null : 1, assignedAt: u.createdAt })),
      overrides: u.id === 105 ? [{ permission: 'chat.post', effect: 'deny', reason: 'Repeated abuse in chat', expiresAt: new Date(now + 2 * day).toISOString(), grantedBy: 2, grantedAt: new Date(now - day).toISOString() }] : [],
    }
    return { user: toUser(u), access }
  }
  if (p === '/api/admin/audit-logs') {
    const before = Number(q.get('before')) || Infinity
    const limit = Number(q.get('limit') ?? 25)
    const items = AUDIT.filter(
      (a) =>
        a.id < before &&
        (!q.get('action') || a.action.startsWith(q.get('action')!)) &&
        (!q.get('entityType') || a.entityType === q.get('entityType')) &&
        (!q.get('entityId') || a.entityId === q.get('entityId')),
    ).slice(0, limit)
    return { items, nextCursor: items.length === limit ? items.at(-1)!.id : null }
  }
  throw new ApiError(503, 'preview', 'Not available in the UI preview.')
}
