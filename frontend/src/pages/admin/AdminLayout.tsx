import { Navigate, NavLink, Outlet } from 'react-router'
import { useAuth } from '../../auth/auth-context'

const TABS = [
  { to: '/admin/users', label: 'Users', permission: 'user.read' },
  { to: '/admin/roles', label: 'Roles', permission: 'role.read' },
  { to: '/admin/audit', label: 'Activity', permission: 'audit.read' },
]

export function AdminLayout() {
  const { can } = useAuth()
  const tabs = TABS.filter((t) => can(t.permission))
  return (
    <div>
      <nav aria-label="Admin sections" className="-mx-4 mb-5 overflow-x-auto border-b border-border px-4">
        <ul className="flex min-w-max gap-1">
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                className={({ isActive }) =>
                  `flex min-h-11 items-center border-b-2 px-3 text-sm font-medium ${isActive ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-text'}`
                }
              >
                {t.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Outlet />
    </div>
  )
}

export function AdminIndex() {
  const { can } = useAuth()
  const first = TABS.find((t) => can(t.permission))
  return <Navigate to={first?.to ?? '/'} replace />
}
