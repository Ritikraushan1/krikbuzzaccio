// DEV ONLY: demo sign-ins so every role's screens can be explored while the backend is stopped.
// `import.meta.env.DEV` is false in production builds, so all of this is compiled out there.
// It never talks to the server; any real API call still fails without a real token.

import type { User } from '../lib/types'

const KEY = 'krikbuzz.devPreview'

export type PreviewRole = 'super_admin' | 'admin' | 'match_manager' | 'commentator' | 'fan'

const FAN = ['prediction.create', 'chat.post', 'ask.use']
const ALL = [
  'match.create', 'match.update', 'match.delete', 'match.simulate', 'commentary.write', 'commentary.edit',
  'chat.moderate', 'user.read', 'user.manage', 'role.read', 'role.manage', 'audit.read', ...FAN,
]

// Names and emails line up with the sample managers/users, so "my matches" etc. resolve.
const DEMO_USERS: Record<PreviewRole, { name: string; email: string; id: number; permissions: string[] }> = {
  super_admin: { id: 1, name: 'Preview Admin', email: 'preview@krikbuzz.local', permissions: ALL },
  admin: { id: 2, name: 'Neha Kapoor', email: 'neha@krikbuzz.local', permissions: ALL.filter((p) => p !== 'role.manage') },
  match_manager: { id: 101, name: 'Aditi Rao', email: 'aditi@krikbuzz.local', permissions: ['match.create', 'match.update', 'match.simulate', ...FAN] },
  commentator: { id: 6, name: 'Harsha B.', email: 'harsha@krikbuzz.local', permissions: ['commentary.write', 'commentary.edit', ...FAN] },
  fan: { id: 109, name: 'Priya Das', email: 'priya@example.com', permissions: FAN },
}

export const devPreviewEnabled = import.meta.env.DEV

function readRole(): PreviewRole | null {
  try {
    const v = localStorage.getItem(KEY)
    return v && v in DEMO_USERS ? (v as PreviewRole) : null
  } catch {
    return null
  }
}

export function readDevPreview(): User | null {
  if (!devPreviewEnabled) return null
  const role = readRole()
  if (!role) return null
  const u = DEMO_USERS[role]
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role,
    roles: role === 'fan' ? ['fan'] : [role, 'fan'],
    permissions: u.permissions,
    status: 'active',
    createdAt: new Date().toISOString(),
  }
}

/** Start a demo session as `role`, or end it with `false`. */
export function setDevPreview(role: PreviewRole | false) {
  if (!devPreviewEnabled) return
  try {
    if (role) localStorage.setItem(KEY, role)
    else localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: the demo just won't stick.
  }
}

export const demoNameFor = (role: PreviewRole) => DEMO_USERS[role].name
