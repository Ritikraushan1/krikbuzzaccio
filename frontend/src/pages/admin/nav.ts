import type { IconName } from '../../components/Icon'

export interface NavItem {
  to: string
  label: string
  icon: IconName
  /** Any one of these shows the item (the area's own route guard has already let the user in). */
  anyOf: string[]
  keywords?: string
  end?: boolean
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const ADMIN_NAV: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: 'dashboard', anyOf: ['user.read', 'role.read', 'audit.read'], end: true, keywords: 'home stats viewers' }],
  },
  {
    label: 'Cricket',
    items: [
      { to: '/admin/matches', label: 'Matches', icon: 'matches', anyOf: ['match.create', 'match.update'], keywords: 'fixtures live add assign' },
      { to: '/admin/schedule', label: 'Schedule', icon: 'calendar', anyOf: ['match.update'], keywords: 'calendar week upcoming' },
      { to: '/admin/managers', label: 'Match managers', icon: 'managers', anyOf: ['user.read'], keywords: 'staff assign workload' },
    ],
  },
  {
    label: 'Community',
    items: [
      { to: '/admin/moderation', label: 'Moderation', icon: 'moderation', anyOf: ['chat.moderate'], keywords: 'chat blocked flagged abuse' },
      { to: '/admin/users', label: 'Users', icon: 'users', anyOf: ['user.read'], keywords: 'fans people accounts' },
    ],
  },
  {
    label: 'Access',
    items: [
      { to: '/admin/roles', label: 'Roles', icon: 'roles', anyOf: ['role.read'], keywords: 'permissions rbac' },
      { to: '/admin/audit', label: 'Activity', icon: 'activity', anyOf: ['audit.read'], keywords: 'audit log history' },
    ],
  },
]

export const MANAGER_NAV: NavGroup[] = [
  {
    label: 'My day',
    items: [{ to: '/manager', label: 'Today', icon: 'home', anyOf: ['match.update', 'match.simulate'], end: true, keywords: 'home on air' }],
  },
  {
    label: 'My matches',
    items: [
      { to: '/manager/matches', label: 'My matches', icon: 'matches', anyOf: ['match.update'], keywords: 'fixtures assigned' },
      { to: '/manager/control', label: 'Control room', icon: 'live', anyOf: ['match.update', 'match.simulate'], keywords: 'scoring simulator announce live' },
      { to: '/manager/schedule', label: 'Schedule', icon: 'calendar', anyOf: ['match.update'], keywords: 'calendar week upcoming' },
    ],
  },
]

export const visibleItems = (nav: NavGroup[], can: (p: string) => boolean) => nav.flatMap((g) => g.items).filter((i) => i.anyOf.some(can))
