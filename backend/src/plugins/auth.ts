import type { FastifyRequest } from 'fastify';
import { pool } from '../db/pool.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { verifyToken } from '../lib/jwt.js';
import { type AuthUser, loadAuthUser } from '../modules/rbac/authz.js';

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthUser;
  }
}

/**
 * Verifies the Bearer token and loads the user's roles/permissions fresh from the database,
 * so a revoked role, a deny override or a disabled account takes effect on the very next request.
 */
export async function authenticate(req: FastifyRequest): Promise<AuthUser> {
  if (req.auth) return req.auth;

  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) throw unauthorized();

  const claims = verifyToken(token);
  if (!claims) throw unauthorized('Invalid or expired token');

  const user = await loadAuthUser(pool, Number(claims.sub));
  if (!user || user.tokenVersion !== claims.tv) throw unauthorized('Invalid or expired token');
  if (user.status !== 'active') throw forbidden('Account is disabled');

  req.auth = user;
  return user;
}

/** preHandler: the caller must hold every listed permission. */
export function requirePermission(...codes: string[]) {
  return async (req: FastifyRequest) => {
    const user = await authenticate(req);
    if (!codes.every((code) => user.permissions.has(code))) throw forbidden();
  };
}
