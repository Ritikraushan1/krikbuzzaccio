import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/validate.js';
import { requirePermission } from '../../plugins/auth.js';
import { auditContext, listAuditLogs } from '../audit/audit.service.js';
import { pool } from '../../db/pool.js';
import * as rbac from './rbac.service.js';

const UserIdParams = z.object({ id: z.coerce.number().int().positive() });
const RoleCode = z.string().regex(/^[a-z][a-z0-9_]{1,49}$/, 'Role code must be lowercase letters, digits and _');
const PermissionCode = z.string().min(3).max(64);
const FutureDate = z.coerce.date().refine((d) => d.getTime() > Date.now(), 'Must be in the future');

export async function rbacRoutes(app: FastifyInstance) {
  // --- catalogue ------------------------------------------------------------
  app.get('/api/admin/permissions', { preHandler: requirePermission('role.read') }, async () => ({
    permissions: await rbac.listPermissions(),
  }));

  app.get('/api/admin/roles', { preHandler: requirePermission('role.read') }, async () => ({
    roles: await rbac.listRoles(),
  }));

  // --- roles ----------------------------------------------------------------
  app.post('/api/admin/roles', { preHandler: requirePermission('role.manage') }, async (req, reply) => {
    const body = parse(z.object({
      code: RoleCode,
      name: z.string().trim().min(1).max(60),
      description: z.string().trim().max(300).default(''),
      rank: z.number().int().min(1).max(99).default(20),
      permissions: z.array(PermissionCode).default([]),
    }), req.body);
    reply.code(201);
    return { role: await rbac.createRole(req.auth!, auditContext(req), body) };
  });

  app.patch('/api/admin/roles/:code', { preHandler: requirePermission('role.manage') }, async (req) => {
    const { code } = parse(z.object({ code: RoleCode }), req.params);
    const body = parse(z.object({
      name: z.string().trim().min(1).max(60).optional(),
      description: z.string().trim().max(300).optional(),
      rank: z.number().int().min(1).max(99).optional(),
    }), req.body);
    return { role: await rbac.updateRole(req.auth!, auditContext(req), code, body) };
  });

  app.put('/api/admin/roles/:code/permissions', { preHandler: requirePermission('role.manage') }, async (req) => {
    const { code } = parse(z.object({ code: RoleCode }), req.params);
    const { permissions } = parse(z.object({ permissions: z.array(PermissionCode) }), req.body);
    return { role: await rbac.setRolePermissions(req.auth!, auditContext(req), code, permissions) };
  });

  app.delete('/api/admin/roles/:code', { preHandler: requirePermission('role.manage') }, async (req, reply) => {
    const { code } = parse(z.object({ code: RoleCode }), req.params);
    await rbac.deleteRole(req.auth!, auditContext(req), code);
    reply.code(204);
  });

  // --- users ----------------------------------------------------------------
  app.get('/api/admin/users', { preHandler: requirePermission('user.read') }, async (req) => {
    const q = parse(z.object({
      search: z.string().trim().max(100).optional(),
      role: RoleCode.optional(),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      offset: z.coerce.number().int().min(0).default(0),
    }), req.query);
    return rbac.listUsers(q);
  });

  app.get('/api/admin/users/:id', { preHandler: requirePermission('user.read') }, async (req) => {
    const { id } = parse(UserIdParams, req.params);
    return rbac.getUserDetail(id);
  });

  app.post('/api/admin/users/:id/roles', { preHandler: requirePermission('user.manage') }, async (req) => {
    const { id } = parse(UserIdParams, req.params);
    const body = parse(z.object({ role: RoleCode, expiresAt: FutureDate.nullable().default(null) }), req.body);
    return { access: await rbac.assignRole(req.auth!, auditContext(req), id, body.role, body.expiresAt) };
  });

  app.delete('/api/admin/users/:id/roles/:role', { preHandler: requirePermission('user.manage') }, async (req) => {
    const { id, role } = parse(UserIdParams.extend({ role: RoleCode }), req.params);
    return { access: await rbac.revokeRole(req.auth!, auditContext(req), id, role) };
  });

  app.put('/api/admin/users/:id/permissions/:permission', { preHandler: requirePermission('user.manage') }, async (req) => {
    const { id, permission } = parse(UserIdParams.extend({ permission: PermissionCode }), req.params);
    const body = parse(z.object({
      effect: z.enum(['allow', 'deny']),
      reason: z.string().trim().min(1, 'A reason is required').max(300),
      expiresAt: FutureDate.nullable().default(null),
    }), req.body);
    return { access: await rbac.setUserPermission(req.auth!, auditContext(req), id, permission, body) };
  });

  app.delete('/api/admin/users/:id/permissions/:permission', { preHandler: requirePermission('user.manage') }, async (req) => {
    const { id, permission } = parse(UserIdParams.extend({ permission: PermissionCode }), req.params);
    return { access: await rbac.removeUserPermission(req.auth!, auditContext(req), id, permission) };
  });

  app.patch('/api/admin/users/:id/status', { preHandler: requirePermission('user.manage') }, async (req) => {
    const { id } = parse(UserIdParams, req.params);
    const { status } = parse(z.object({ status: z.enum(['active', 'disabled']) }), req.body);
    return rbac.setUserStatus(req.auth!, auditContext(req), id, status);
  });

  // --- audit ----------------------------------------------------------------
  app.get('/api/admin/audit-logs', { preHandler: requirePermission('audit.read') }, async (req) => {
    const q = parse(z.object({
      actorUserId: z.coerce.number().int().positive().optional(),
      action: z.string().max(64).optional(),
      entityType: z.string().max(32).optional(),
      entityId: z.string().max(64).optional(),
      before: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }), req.query);
    return listAuditLogs(pool, { ...q, beforeId: q.before });
  });
}
