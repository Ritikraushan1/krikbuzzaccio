import type { User } from '../lib/types'
import type { IconName } from '../components/Icon'
import { ADMIN_PERMISSIONS, MANAGER_PERMISSIONS } from './permissions'

/**
 * Sign-in portals. Choosing one doesn't grant anything: after the server verifies the password,
 * the account's real permissions decide whether it may enter that portal.
 */
export interface LoginRole {
  code: 'fan' | 'commentator' | 'match_manager' | 'admin'
  label: string
  blurb: string
  icon: IconName
  /** Any one of these permissions lets an account use this portal (none = every account). */
  anyOf: string[]
  home: string
}

export const LOGIN_ROLES: LoginRole[] = [
  { code: 'fan', label: 'Fan', blurb: 'Predict overs, chat and ask the match', icon: 'fan', anyOf: [], home: '/' },
  { code: 'commentator', label: 'Commentator', blurb: 'Write and edit ball-by-ball lines', icon: 'mic', anyOf: ['commentary.write'], home: '/' },
  { code: 'match_manager', label: 'Match manager', blurb: 'Run matches and the ball simulator', icon: 'managers', anyOf: MANAGER_PERMISSIONS, home: '/manager' },
  { code: 'admin', label: 'Admin', blurb: 'Users, roles, moderation and audit', icon: 'moderation', anyOf: ADMIN_PERMISSIONS, home: '/admin' },
]

export const canUseRole = (user: User, role: LoginRole) => role.anyOf.length === 0 || role.anyOf.some((p) => user.permissions.includes(p))

/** The most senior portal this account can enter, for the "sign in as X instead" hint. */
export const bestRoleFor = (user: User) => [...LOGIN_ROLES].reverse().find((r) => canUseRole(user, r)) ?? LOGIN_ROLES[0]

/** Thrown by login when the account doesn't have the portal it signed in through. No session is started. */
export class RoleMismatchError extends Error {
  user: User
  constructor(user: User) {
    super('Role mismatch')
    this.user = user
  }
}
