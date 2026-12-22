import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/api'
import type { AuditLogEntry, Permission, Role, User, UserAccess, UserListItem } from '../../lib/types'

export const adminKeys = {
  roles: ['admin', 'roles'] as const,
  permissions: ['admin', 'permissions'] as const,
  users: (params: object) => ['admin', 'users', params] as const,
  user: (id: number) => ['admin', 'user', id] as const,
  audit: (filters: object) => ['admin', 'audit', filters] as const,
}

export const useRoles = () =>
  useQuery({ queryKey: adminKeys.roles, queryFn: () => api<{ roles: Role[] }>('/api/admin/roles').then((r) => r.roles) })

export const usePermissions = () =>
  useQuery({
    queryKey: adminKeys.permissions,
    queryFn: () => api<{ permissions: Permission[] }>('/api/admin/permissions').then((r) => r.permissions),
    staleTime: Infinity,
  })

export function useUsers(params: { search: string; role: string; offset: number; limit: number }) {
  const qs = new URLSearchParams({ limit: String(params.limit), offset: String(params.offset) })
  if (params.search) qs.set('search', params.search)
  if (params.role) qs.set('role', params.role)
  return useQuery({
    queryKey: adminKeys.users(params),
    queryFn: () => api<{ total: number; items: UserListItem[] }>(`/api/admin/users?${qs}`),
    placeholderData: keepPreviousData,
  })
}

export const useUserDetail = (id: number) =>
  useQuery({
    queryKey: adminKeys.user(id),
    queryFn: () => api<{ user: User; access: UserAccess }>(`/api/admin/users/${id}`),
  })

export function useAuditLogs(filters: { action: string; entityType: string; entityId: string }) {
  return useInfiniteQuery({
    queryKey: adminKeys.audit(filters),
    initialPageParam: null as number | null,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '25' })
      for (const [k, v] of Object.entries(filters)) if (v) qs.set(k, v)
      if (pageParam) qs.set('before', String(pageParam))
      return api<{ items: AuditLogEntry[]; nextCursor: number | null }>(`/api/admin/audit-logs?${qs}`)
    },
    getNextPageParam: (last) => last.nextCursor,
  })
}

/** Wraps a mutation and refreshes everything admin-related (and the caller's own /me) when it succeeds. */
export function useAdminMutation<TVars>(fn: (vars: TVars) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      void queryClient.invalidateQueries({ queryKey: ['me'] })
    },
  })
}

/** code → plain-English description ("chat.post" → "Post in fan chat"); falls back to the code. */
export function usePermissionLabel() {
  const permissions = usePermissions()
  return (code: string) => permissions.data?.find((p) => p.code === code)?.description ?? code
}
