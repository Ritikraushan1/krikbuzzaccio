import { createContext, useContext } from 'react'
import { ADMIN_NAV, MANAGER_NAV, type NavGroup } from './nav'

/**
 * The two staff areas share one shell but are separate apps:
 * /admin   — platform admins (everything, every match)
 * /manager — match managers (only the matches assigned to them)
 */
export type ConsoleArea = 'admin' | 'manager'

export interface ConsoleInfo {
  area: ConsoleArea
  /** Route prefix for links inside the area: '/admin' or '/manager'. */
  base: string
  label: string
  nav: NavGroup[]
}

export const CONSOLES: Record<ConsoleArea, ConsoleInfo> = {
  admin: { area: 'admin', base: '/admin', label: 'Admin', nav: ADMIN_NAV },
  manager: { area: 'manager', base: '/manager', label: 'Manager', nav: MANAGER_NAV },
}

export const ConsoleContext = createContext<ConsoleInfo>(CONSOLES.admin)

export const useConsole = () => useContext(ConsoleContext)
