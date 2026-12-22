import { isUniqueViolation, pool, withTransaction } from '../../db/pool.js';
import { AppError, conflict, forbidden } from '../../lib/errors.js';
import { signToken } from '../../lib/jwt.js';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../../lib/password.js';
import { type AuditContext, recordAudit } from '../audit/audit.service.js';
import { type AuthUser, loadAuthUser, toPublicUser } from '../rbac/authz.js';

const DEFAULT_ROLE = 'fan';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

function session(user: AuthUser) {
  return { token: signToken(user.id, user.tokenVersion), user: toPublicUser(user) };
}

/** Every sign-up is a fan. Roles are never taken from the request body. */
export async function signup(input: { email: string; password: string; name: string }, ctx: AuditContext) {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  try {
    const userId = await withTransaction(async (client) => {
      const { rows } = await client.query(
        'INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3) RETURNING id',
        [email, passwordHash, input.name.trim()],
      );
      const id: number = rows[0].id;
      await client.query(
        `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2`,
        [id, DEFAULT_ROLE],
      );
      await recordAudit(client, { ...ctx, actorUserId: id }, {
        action: 'auth.signup', entityType: 'user', entityId: id,
        after: { email, name: input.name.trim(), roles: [DEFAULT_ROLE] },
      });
      return id;
    });
    return session((await loadAuthUser(pool, userId))!);
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict('An account with this email already exists');
    throw err;
  }
}

export async function login(input: { email: string; password: string }, ctx: AuditContext) {
  const email = normalizeEmail(input.email);
  const { rows } = await pool.query('SELECT id, password_hash, status FROM users WHERE lower(email) = $1', [email]);
  const row = rows[0];
  // Always run bcrypt, even for unknown emails, so response time doesn't reveal which emails exist.
  const passwordOk = await verifyPassword(input.password, row?.password_hash ?? DUMMY_HASH);

  if (!row || !passwordOk) {
    await recordAudit(pool, { ...ctx, actorUserId: null }, {
      action: 'auth.login.failed', entityType: 'user', entityId: row?.id ?? null,
      metadata: { email, reason: row ? 'bad_password' : 'unknown_email' },
    });
    throw new AppError(401, 'invalid_credentials', 'Invalid email or password');
  }
  if (row.status !== 'active') {
    await recordAudit(pool, { ...ctx, actorUserId: null }, {
      action: 'auth.login.failed', entityType: 'user', entityId: row.id, metadata: { email, reason: 'disabled' },
    });
    throw forbidden('Account is disabled');
  }

  await pool.query('UPDATE users SET last_login_at = now() WHERE id = $1', [row.id]);
  await recordAudit(pool, { ...ctx, actorUserId: row.id }, {
    action: 'auth.login.success', entityType: 'user', entityId: row.id,
  });
  return session((await loadAuthUser(pool, row.id))!);
}

/** Invalidates every token this user holds (all devices). */
export async function logoutAll(user: AuthUser, ctx: AuditContext) {
  await withTransaction(async (client) => {
    await client.query('UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE id = $1', [user.id]);
    await recordAudit(client, ctx, { action: 'auth.logout_all', entityType: 'user', entityId: user.id });
  });
}
