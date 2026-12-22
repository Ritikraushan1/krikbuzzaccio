import { createBrowserRouter, RouterProvider } from 'react-router'
import { RequireAuth, RequireGuest, RequirePermission } from './auth/guards'
import { ADMIN_PERMISSIONS } from './auth/permissions'
import { AppLayout } from './components/AppLayout'
import { AdminIndex, AdminLayout } from './pages/admin/AdminLayout'
import { AuditLogPage } from './pages/admin/AuditLogPage'
import { RolesPage } from './pages/admin/RolesPage'
import { UserDetailPage } from './pages/admin/UserDetailPage'
import { UsersPage } from './pages/admin/UsersPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SignupPage } from './pages/SignupPage'

const router = createBrowserRouter([
  {
    element: <RequireGuest />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/signup', element: <SignupPage /> },
    ],
  },
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        path: '/admin',
        element: <RequireAuth />,
        children: [
          {
            element: <RequirePermission anyOf={ADMIN_PERMISSIONS} />,
            children: [
              {
                element: <AdminLayout />,
                children: [
                  { index: true, element: <AdminIndex /> },
                  { element: <RequirePermission anyOf={['user.read']} />, children: [
                    { path: 'users', element: <UsersPage /> },
                    { path: 'users/:id', element: <UserDetailPage /> },
                  ] },
                  { path: 'roles', element: <RequirePermission anyOf={['role.read']} />, children: [{ index: true, element: <RolesPage /> }] },
                  { path: 'audit', element: <RequirePermission anyOf={['audit.read']} />, children: [{ index: true, element: <AuditLogPage /> }] },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
