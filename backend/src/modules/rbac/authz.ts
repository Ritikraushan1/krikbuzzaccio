import type { Db } from '../../db/pool.js';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  status: 'active' | 'disabled';
  tokenVersion: number;
  /** Active role codes, most senior first. */
  roles: string[];
  /** Effective permission codes after role grants and per-user allow/deny overrides. */
  permissions: Set<string>;
  createdAt: Date;
}

const ACTIVE = (alias: string) => `(${alias}.expires_at IS NULL OR ${alias}.expires_at > now())`;

/**
 * Loads a user with their active roles and effective permissions in one round trip:
 *   (role permissions ∪ direct allows) − direct denies
 */
export async function loadAuthUser(db: Db, userId: number): Promise<AuthUser | null> {
  const { rows } = await db.query(
    `SELECT u.id, u.email, u.name, u.status, u.token_version, u.created_at,
            COALESCE((SELECT array_agg(r.code ORDER BY r.rank DESC, r.code)
                        FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                       WHERE ur.user_id = u.id AND ${ACTIVE('ur')}), '{}') AS roles,
            COALESCE((SELECT array_agg(code) FROM (
                       (SELECT p.code FROM user_roles ur
                          JOIN role_permissions rp ON rp.role_id = ur.role_id
                          JOIN permissions p ON p.id = rp.permission_id
                         WHERE ur.user_id = u.id AND ${ACTIVE('ur')}
                        UNION
                        SELECT p.code FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
                         WHERE up.user_id = u.id AND up.effect = 'allow' AND ${ACTIVE('up')})
                       EXCEPT
                       SELECT p.code FROM user_permissions up JOIN permissions p ON p.id = up.permission_id
                        WHERE up.user_id = u.id AND up.effect = 'deny' AND ${ACTIVE('up')}
                     ) eff), '{}') AS permissions
       FROM users u
      WHERE u.id = $1`,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    status: row.status,
    tokenVersion: row.token_version,
    roles: row.roles,
    permissions: new Set(row.permissions),
    createdAt: row.created_at,
  };
}

export const isSuperAdmin = (user: Pick<AuthUser, 'roles'>) => user.roles.includes('super_admin');

/** Shape returned to clients. `role` is the most senior active role (the contract's single role field). */
export function toPublicUser(user: AuthUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.roles[0] ?? null,
    roles: user.roles,
    permissions: [...user.permissions].sort(),
    status: user.status,
    createdAt: user.createdAt,
  };
}
