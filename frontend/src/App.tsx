import { createBrowserRouter, RouterProvider } from 'react-router'
import { RequireAuth, RequireGuest, RequirePermission } from './auth/guards'
import { ADMIN_PERMISSIONS, MANAGER_PERMISSIONS } from './auth/permissions'
import { AppLayout } from './components/AppLayout'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AuditLogPage } from './pages/admin/AuditLogPage'
import { DashboardPage } from './pages/admin/dashboard/DashboardPage'
import { ManagerHomePage } from './pages/admin/manager/ManagerHomePage'
import { MatchControlPage } from './pages/admin/manager/MatchControlPage'
import { ControlRoomRedirect, SchedulePage } from './pages/admin/manager/SchedulePage'
import { ManagersPage } from './pages/admin/managers/ManagersPage'
import { MatchesPage } from './pages/admin/matches/MatchesPage'
import { ModerationPage } from './pages/admin/moderation/ModerationPage'
import { RolesPage } from './pages/admin/RolesPage'
import { UserDetailPage } from './pages/admin/UserDetailPage'
import { UsersPage } from './pages/admin/UsersPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SignupPage } from './pages/SignupPage'

const gate = (anyOf: string[], children: object[]) => ({ element: <RequirePermission anyOf={anyOf} />, children })

const router = createBrowserRouter([
  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
    ],
  },
  // Admin console: platform admins, every match.
  {
    path: '/admin',
    element: <RequireAuth />,
    children: [
      gate(ADMIN_PERMISSIONS, [
        {
          element: <AdminLayout area="admin" />,
          children: [
            { index: true, element: <DashboardPage /> },
            gate(['match.create', 'match.update'], [
              { path: 'matches', element: <MatchesPage /> },
              { path: 'matches/:id', element: <MatchControlPage /> },
              { path: 'schedule', element: <SchedulePage /> },
            ]),
            gate(['user.read'], [
              { path: 'managers', element: <ManagersPage /> },
              { path: 'users', element: <UsersPage /> },
              { path: 'users/:id', element: <UserDetailPage /> },
            ]),
            gate(['chat.moderate'], [{ path: 'moderation', element: <ModerationPage /> }]),
            gate(['role.read'], [{ path: 'roles', element: <RolesPage /> }]),
            gate(['audit.read'], [{ path: 'audit', element: <AuditLogPage /> }]),
          ],
        },
      ]),
    ],
  },
  // Manager desk: match managers, only their own matches.
  {
    path: '/manager',
    element: <RequireAuth />,
    children: [
      gate(MANAGER_PERMISSIONS, [
        {
          element: <AdminLayout area="manager" />,
          children: [
            { index: true, element: <ManagerHomePage /> },
            { path: 'matches', element: <MatchesPage /> },
            { path: 'matches/:id', element: <MatchControlPage /> },
            { path: 'control', element: <ControlRoomRedirect /> },
            { path: 'schedule', element: <SchedulePage /> },
          ],
        },
      ]),
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
