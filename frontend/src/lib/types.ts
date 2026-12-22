export interface User {
  id: number
  email: string
  name: string
  role: string | null
  roles: string[]
  permissions: string[]
  status: 'active' | 'disabled'
  createdAt: string
}

export interface Session {
  token: string
  user: User
}

export interface Role {
  id: number
  code: string
  name: string
  description: string
  rank: number
  isSystem: boolean
  permissions: string[]
  userCount: number
}

export interface Permission {
  code: string
  resource: string
  action: string
  description: string
}

export interface UserListItem {
  id: number
  email: string
  name: string
  status: 'active' | 'disabled'
  lastLoginAt: string | null
  createdAt: string
  roles: string[]
}

export interface UserAccess {
  roles: { role: string; expiresAt: string | null; assignedBy: number | null; assignedAt: string }[]
  overrides: {
    permission: string
    effect: 'allow' | 'deny'
    reason: string
    expiresAt: string | null
    grantedBy: number | null
    grantedAt: string
  }[]
}

export interface AuditLogEntry {
  id: number
  actorUserId: number | null
  actorEmail: string | null
  action: string
  entityType: string
  entityId: string | null
  before: unknown
  after: unknown
  metadata: Record<string, unknown>
  ip: string | null
  userAgent: string | null
  requestId: string | null
  createdAt: string
}
