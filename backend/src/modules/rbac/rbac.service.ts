import type pg from 'pg';
import { type Db, isUniqueViolation, pool, withTransaction } from '../../db/pool.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { type AuditContext, recordAudit } from '../audit/audit.service.js';
import { type AuthUser, isSuperAdmin, loadAuthUser, toPublicUser } from './authz.js';

// ---------------------------------------------------------------------------
// Escalation guards. Rules for anyone who is not a super admin:
//   - you cannot change your own access (no self-escalation, no locking yourself out)
//   - you cannot touch a super admin's account
//   - you can only hand out permissions you hold yourself (directly or via a role)
// ---------------------------------------------------------------------------

async function lockTargetUser(client: pg.PoolClient, actor: AuthUser, targetUserId: number): Promise<AuthUser> {
  if (actor.id === targetUserId) throw forbidden('You cannot change your own access');
  // Row lock serialises concurrent access changes to the same user.
  const { rowCount } = await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [targetUserId]);
  if (!rowCount) throw notFound('User not found');
  const target = (await loadAuthUser(client, targetUserId))!;
  if (isSuperAdmin(target) && !isSuperAdmin(actor)) throw forbidden('Only a super admin can change a super admin');
  return target;
}

function assertCanGrant(actor: AuthUser, permissionCodes: string[]) {
  if (isSuperAdmin(actor)) return;
  const missing = permissionCodes.filter((code) => !actor.permissions.has(code));
  if (missing.length) throw forbidden(`You cannot grant permissions you do not hold: ${missing.join(', ')}`);
}

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

async function getRoleByCode(db: Db, code: string) {
  const { rows } = await db.query(
    `SELECT r.id, r.code, r.name, r.description, r.rank, r.is_system AS "isSystem",
            COALESCE(array_agg(p.code ORDER BY p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
      WHERE r.code = $1
      GROUP BY r.id`,
    [code],
  );
  return rows[0] ?? null;
}

async function resolvePermissionIds(db: Db, codes: string[]): Promise<number[]> {
  const unique = [...new Set(codes)];
  const { rows } = await db.query('SELECT id, code FROM permissions WHERE code = ANY($1)', [unique]);
  if (rows.length !== unique.length) {
    const known = new Set(rows.map((r) => r.code));
    throw badRequest(`Unknown permissions: ${unique.filter((c) => !known.has(c)).join(', ')}`);
  }
  return rows.map((r) => r.id);
}

/** Direct (non-derived) access of a user: used for audit before/after snapshots and the admin detail view. */
async function accessSnapshot(db: Db, userId: number) {
  const roles = await db.query(
    `SELECT r.code AS role, ur.expires_at AS "expiresAt", ur.assigned_by AS "assignedBy", ur.assigned_at AS "assignedAt"
       FROM user_roles ur JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = $1 ORDER BY r.rank DESC`,
    [userId],
  );
  const overrides = await db.query(
    `SELECT p.code AS permission, up.effect, up.reason, up.expires_at AS "expiresAt",
            up.granted_by AS "grantedBy", up.granted_at AS "grantedAt"
       FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
      WHERE up.user_id = $1 ORDER BY p.code`,
    [userId],
  );
  return { roles: roles.rows, overrides: overrides.rows };
}

// ---------------------------------------------------------------------------
// Read APIs
// ---------------------------------------------------------------------------

export async function listPermissions() {
  const { rows } = await pool.query('SELECT code, resource, action, description FROM permissions ORDER BY resource, action');
  return rows;
}

export async function listRoles() {
  const { rows } = await pool.query(
    `SELECT r.id, r.code, r.name, r.description, r.rank, r.is_system AS "isSystem",
            COALESCE(array_agg(p.code ORDER BY p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions,
            (SELECT count(*)::int FROM user_roles ur WHERE ur.role_id = r.id) AS "userCount"
       FROM roles r
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
      GROUP BY r.id
      ORDER BY r.rank DESC, r.code`,
  );
  return rows;
}

export async function listUsers(q: { search?: string; role?: string; limit: number; offset: number }) {
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.name, u.status, u.last_login_at AS "lastLoginAt", u.created_at AS "createdAt",
            COALESCE(array_agg(r.code ORDER BY r.rank DESC) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles,
            count(*) OVER()::int AS total
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id AND (ur.expires_at IS NULL OR ur.expires_at > now())
       LEFT JOIN roles r ON r.id = ur.role_id
      WHERE ($1::text IS NULL OR u.email ILIKE '%' || $1 || '%' OR u.name ILIKE '%' || $1 || '%')
        AND ($2::text IS NULL OR EXISTS (
              SELECT 1 FROM user_roles ur2 JOIN roles r2 ON r2.id = ur2.role_id
               WHERE ur2.user_id = u.id AND r2.code = $2 AND (ur2.expires_at IS NULL OR ur2.expires_at > now())))
      GROUP BY u.id
      ORDER BY u.id
      LIMIT $3 OFFSET $4`,
    [q.search || null, q.role || null, q.limit, q.offset],
  );
  return { total: rows[0]?.total ?? 0, items: rows.map(({ total: _total, ...u }) => u) };
}

export async function getUserDetail(userId: number) {
  const user = await loadAuthUser(pool, userId);
  if (!user) throw notFound('User not found');
  return { user: toPublicUser(user), access: await accessSnapshot(pool, userId) };
}

// ---------------------------------------------------------------------------
// User access changes (each one is a transaction + an audit row)
// ---------------------------------------------------------------------------

export async function assignRole(actor: AuthUser, ctx: AuditContext, userId: number, roleCode: string, expiresAt: Date | null) {
  return withTransaction(async (client) => {
    await lockTargetUser(client, actor, userId);
    const role = await getRoleByCode(client, roleCode);
    if (!role) throw notFound(`Role '${roleCode}' not found`);
    if (role.code === 'super_admin' && !isSuperAdmin(actor)) throw forbidden('Only a super admin can assign super_admin');
    assertCanGrant(actor, role.permissions);

    const before = await accessSnapshot(client, userId);
    await client.query(
      `INSERT INTO user_roles (user_id, role_id, assigned_by, expires_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, role_id) DO UPDATE
         SET assigned_by = EXCLUDED.assigned_by, assigned_at = now(), expires_at = EXCLUDED.expires_at`,
      [userId, role.id, actor.id, expiresAt],
    );
    const after = await accessSnapshot(client, userId);
    await recordAudit(client, ctx, {
      action: 'user.role.assign', entityType: 'user', entityId: userId, before, after,
      metadata: { role: role.code, expiresAt },
    });
    return after;
  });
}

export async function revokeRole(actor: AuthUser, ctx: AuditContext, userId: number, roleCode: string) {
  return withTransaction(async (client) => {
    await lockTargetUser(client, actor, userId);
    const role = await getRoleByCode(client, roleCode);
    if (!role) throw notFound(`Role '${roleCode}' not found`);
    if (role.code === 'super_admin' && !isSuperAdmin(actor)) throw forbidden('Only a super admin can revoke super_admin');
    assertCanGrant(actor, role.permissions);

    const before = await accessSnapshot(client, userId);
    const { rowCount } = await client.query('DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2', [userId, role.id]);
    if (!rowCount) throw notFound(`User does not have role '${roleCode}'`);
    const after = await accessSnapshot(client, userId);
    await recordAudit(client, ctx, {
      action: 'user.role.revoke', entityType: 'user', entityId: userId, before, after, metadata: { role: role.code },
    });
    return after;
  });
}

export async function setUserPermission(
  actor: AuthUser,
  ctx: AuditContext,
  userId: number,
  permissionCode: string,
  input: { effect: 'allow' | 'deny'; reason: string; expiresAt: Date | null },
) {
  return withTransaction(async (client) => {
    await lockTargetUser(client, actor, userId);
    const [permissionId] = await resolvePermissionIds(client, [permissionCode]);
    // Deny overrides are also limited to your own scope: you manage only what you could grant.
    assertCanGrant(actor, [permissionCode]);

    const before = await accessSnapshot(client, userId);
    await client.query(
      `INSERT INTO user_permissions (user_id, permission_id, effect, reason, granted_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, permission_id) DO UPDATE
         SET effect = EXCLUDED.effect, reason = EXCLUDED.reason, granted_by = EXCLUDED.granted_by,
             granted_at = now(), expires_at = EXCLUDED.expires_at`,
      [userId, permissionId, input.effect, input.reason, actor.id, input.expiresAt],
    );
    const after = await accessSnapshot(client, userId);
    await recordAudit(client, ctx, {
      action: input.effect === 'allow' ? 'user.permission.allow' : 'user.permission.deny',
      entityType: 'user', entityId: userId, before, after,
      metadata: { permission: permissionCode, reason: input.reason, expiresAt: input.expiresAt },
    });
    return after;
  });
}

export async function removeUserPermission(actor: AuthUser, ctx: AuditContext, userId: number, permissionCode: string) {
  return withTransaction(async (client) => {
    await lockTargetUser(client, actor, userId);
    const [permissionId] = await resolvePermissionIds(client, [permissionCode]);
    assertCanGrant(actor, [permissionCode]);

    const before = await accessSnapshot(client, userId);
    const { rowCount } = await client.query(
      'DELETE FROM user_permissions WHERE user_id = $1 AND permission_id = $2',
      [userId, permissionId],
    );
    if (!rowCount) throw notFound(`User has no override for '${permissionCode}'`);
    const after = await accessSnapshot(client, userId);
    await recordAudit(client, ctx, {
      action: 'user.permission.remove', entityType: 'user', entityId: userId, before, after,
      metadata: { permission: permissionCode },
    });
    return after;
  });
}

export async function setUserStatus(actor: AuthUser, ctx: AuditContext, userId: number, status: 'active' | 'disabled') {
  return withTransaction(async (client) => {
    const target = await lockTargetUser(client, actor, userId);
    if (target.status === status) return { status };
    // Disabling also bumps token_version so every outstanding token dies immediately.
    await client.query(
      `UPDATE users SET status = $2, updated_at = now(),
              token_version = token_version + CASE WHEN $2 = 'disabled' THEN 1 ELSE 0 END
        WHERE id = $1`,
      [userId, status],
    );
    await recordAudit(client, ctx, {
      action: 'user.status.change', entityType: 'user', entityId: userId,
      before: { status: target.status }, after: { status },
    });
    return { status };
  });
}

// ---------------------------------------------------------------------------
// Role management
// ---------------------------------------------------------------------------

export async function createRole(
  actor: AuthUser,
  ctx: AuditContext,
  input: { code: string; name: string; description: string; rank: number; permissions: string[] },
) {
  assertCanGrant(actor, input.permissions);
  try {
    return await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO roles (code, name, description, rank, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [input.code, input.name, input.description, input.rank, actor.id],
      );
      const roleId = rows[0].id;
      const permissionIds = await resolvePermissionIds(client, input.permissions);
      await client.query(
        `INSERT INTO role_permissions (role_id, permission_id, granted_by) SELECT $1, unnest($2::bigint[]), $3`,
        [roleId, permissionIds, actor.id],
      );
      const after = await getRoleByCode(client, input.code);
      await recordAudit(client, ctx, { action: 'role.create', entityType: 'role', entityId: input.code, after });
      return after;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict(`Role '${input.code}' already exists`);
    throw err;
  }
}

export async function updateRole(
  actor: AuthUser,
  ctx: AuditContext,
  code: string,
  input: { name?: string; description?: string; rank?: number },
) {
  return withTransaction(async (client) => {
    const before = await getRoleByCode(client, code);
    if (!before) throw notFound(`Role '${code}' not found`);
    if (before.code === 'super_admin' && !isSuperAdmin(actor)) throw forbidden();
    await client.query(
      `UPDATE roles SET name = COALESCE($2, name), description = COALESCE($3, description),
                        rank = COALESCE($4, rank), updated_at = now()
        WHERE id = $1`,
      [before.id, input.name ?? null, input.description ?? null, input.rank ?? null],
    );
    const after = await getRoleByCode(client, code);
    await recordAudit(client, ctx, { action: 'role.update', entityType: 'role', entityId: code, before, after });
    return after;
  });
}

export async function setRolePermissions(actor: AuthUser, ctx: AuditContext, code: string, permissionCodes: string[]) {
  return withTransaction(async (client) => {
    const { rowCount } = await client.query('SELECT 1 FROM roles WHERE code = $1 FOR UPDATE', [code]);
    if (!rowCount) throw notFound(`Role '${code}' not found`);
    if (code === 'super_admin') throw forbidden('super_admin always has every permission');
    const before = await getRoleByCode(client, code);
    // Adding or removing: both must be inside the actor's own scope.
    const removed = before.permissions.filter((p: string) => !permissionCodes.includes(p));
    assertCanGrant(actor, [...permissionCodes, ...removed]);

    const permissionIds = await resolvePermissionIds(client, permissionCodes);
    await client.query('DELETE FROM role_permissions WHERE role_id = $1', [before.id]);
    await client.query(
      `INSERT INTO role_permissions (role_id, permission_id, granted_by) SELECT $1, unnest($2::bigint[]), $3`,
      [before.id, permissionIds, actor.id],
    );
    const after = await getRoleByCode(client, code);
    await recordAudit(client, ctx, { action: 'role.permissions.set', entityType: 'role', entityId: code, before, after });
    return after;
  });
}

export async function deleteRole(actor: AuthUser, ctx: AuditContext, code: string) {
  return withTransaction(async (client) => {
    const before = await getRoleByCode(client, code);
    if (!before) throw notFound(`Role '${code}' not found`);
    if (before.isSystem) throw forbidden('System roles cannot be deleted');
    assertCanGrant(actor, before.permissions);
    const holders = await client.query(
      'SELECT user_id AS "userId", expires_at AS "expiresAt" FROM user_roles WHERE role_id = $1',
      [before.id],
    );
    await client.query('DELETE FROM roles WHERE id = $1', [before.id]);
    await recordAudit(client, ctx, {
      action: 'role.delete', entityType: 'role', entityId: code, before: { ...before, holders: holders.rows },
    });
  });
}
