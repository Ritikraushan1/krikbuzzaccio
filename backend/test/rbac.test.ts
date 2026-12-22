import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import { bearer, loginSuperAdmin, makeApp, signupUser } from './helpers.js';

let app: FastifyInstance;
let root: string; // super admin token

beforeAll(async () => {
  app = await makeApp();
  root = (await loginSuperAdmin(app)).token;
});
afterAll(async () => { await app.close(); });

const me = async (token: string) =>
  (await app.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(token) })).json().user;

const assignRole = (token: string, userId: number, role: string, expiresAt?: string) =>
  app.inject({ method: 'POST', url: `/api/admin/users/${userId}/roles`, headers: bearer(token), payload: { role, expiresAt } });

/** A fresh user promoted to `role` by the super admin. */
async function userWithRole(role: string) {
  const u = await signupUser(app);
  expect((await assignRole(root, u.user.id, role)).statusCode).toBe(200);
  return u;
}

describe('seeded roles', () => {
  it('bootstrap super admin has every permission', async () => {
    const user = await me(root);
    expect(user.role).toBe('super_admin');
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM permissions');
    expect(user.permissions).toHaveLength(rows[0].n);
  });

  it('lists roles with their permissions', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/roles', headers: bearer(root) });
    expect(res.statusCode).toBe(200);
    const codes = res.json().roles.map((r: { code: string }) => r.code);
    expect(codes).toEqual(['super_admin', 'admin', 'match_manager', 'commentator', 'fan']);
    const commentator = res.json().roles.find((r: { code: string }) => r.code === 'commentator');
    expect(commentator.permissions).toEqual(expect.arrayContaining(['commentary.write', 'commentary.edit']));
    expect(commentator.permissions).not.toContain('match.create');
  });
});

describe('server-side enforcement', () => {
  it('a fan gets 403 on admin endpoints, an anonymous caller 401', async () => {
    const fan = await signupUser(app);
    for (const url of ['/api/admin/users', '/api/admin/roles', '/api/admin/audit-logs']) {
      expect((await app.inject({ method: 'GET', url, headers: bearer(fan.token) })).statusCode).toBe(403);
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401);
    }
  });

  it('a role change applies to the very next request with the same token', async () => {
    const fan = await signupUser(app);
    expect((await app.inject({ method: 'GET', url: '/api/admin/users', headers: bearer(fan.token) })).statusCode).toBe(403);
    await assignRole(root, fan.user.id, 'admin');
    expect((await app.inject({ method: 'GET', url: '/api/admin/users', headers: bearer(fan.token) })).statusCode).toBe(200);
    expect((await me(fan.token)).role).toBe('admin');
  });
});

describe('user roles and permission overrides', () => {
  it('assigns and revokes a role, with before/after in the audit log', async () => {
    const fan = await signupUser(app);
    const res = await assignRole(root, fan.user.id, 'commentator');
    expect(res.statusCode).toBe(200);
    expect((await me(fan.token)).permissions).toContain('commentary.write');

    const del = await app.inject({ method: 'DELETE', url: `/api/admin/users/${fan.user.id}/roles/commentator`, headers: bearer(root) });
    expect(del.statusCode).toBe(200);
    expect((await me(fan.token)).permissions).not.toContain('commentary.write');

    const { rows } = await pool.query(
      `SELECT action, before, after, actor_user_id FROM audit_logs
        WHERE entity_type = 'user' AND entity_id = $1 AND action LIKE 'user.role.%' ORDER BY id`,
      [String(fan.user.id)],
    );
    expect(rows.map((r) => r.action)).toEqual(['user.role.assign', 'user.role.revoke']);
    expect(rows[0].before.roles.map((r: { role: string }) => r.role)).toEqual(['fan']);
    expect(rows[0].after.roles.map((r: { role: string }) => r.role)).toEqual(['commentator', 'fan']);
    expect(rows[0].actor_user_id).toBe((await me(root)).id);
  });

  it('a deny override removes a permission the role grants; removing it restores it', async () => {
    const fan = await signupUser(app);
    const url = `/api/admin/users/${fan.user.id}/permissions/chat.post`;
    const deny = await app.inject({ method: 'PUT', url, headers: bearer(root), payload: { effect: 'deny', reason: 'abusive chat' } });
    expect(deny.statusCode).toBe(200);
    expect((await me(fan.token)).permissions).not.toContain('chat.post');

    expect((await app.inject({ method: 'DELETE', url, headers: bearer(root) })).statusCode).toBe(200);
    expect((await me(fan.token)).permissions).toContain('chat.post');
  });

  it('an allow override grants one extra permission', async () => {
    const fan = await signupUser(app);
    await app.inject({
      method: 'PUT', url: `/api/admin/users/${fan.user.id}/permissions/commentary.write`, headers: bearer(root),
      payload: { effect: 'allow', reason: 'guest commentator' },
    });
    const user = await me(fan.token);
    expect(user.permissions).toContain('commentary.write');
    expect(user.roles).toEqual(['fan']);
  });

  it('overrides require a reason', async () => {
    const fan = await signupUser(app);
    const res = await app.inject({
      method: 'PUT', url: `/api/admin/users/${fan.user.id}/permissions/chat.post`, headers: bearer(root),
      payload: { effect: 'deny' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('an expired role no longer counts', async () => {
    const fan = await signupUser(app);
    await assignRole(root, fan.user.id, 'match_manager', new Date(Date.now() + 60_000).toISOString());
    expect((await me(fan.token)).roles).toContain('match_manager');
    await pool.query(
      `UPDATE user_roles SET expires_at = now() - interval '1 second'
        WHERE user_id = $1 AND role_id = (SELECT id FROM roles WHERE code = 'match_manager')`,
      [fan.user.id],
    );
    expect((await me(fan.token)).roles).toEqual(['fan']);
  });

  it('disabling a user kills their tokens and blocks login', async () => {
    const fan = await signupUser(app);
    const res = await app.inject({
      method: 'PATCH', url: `/api/admin/users/${fan.user.id}/status`, headers: bearer(root), payload: { status: 'disabled' },
    });
    expect(res.statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(fan.token) })).statusCode).toBe(401);
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: fan.user.email, password: fan.password } });
    expect(login.statusCode).toBe(403);
  });
});

describe('privilege escalation guards', () => {
  it('an admin cannot assign super_admin or grant role.manage (they do not hold it)', async () => {
    const admin = await userWithRole('admin');
    const fan = await signupUser(app);
    expect((await assignRole(admin.token, fan.user.id, 'super_admin')).statusCode).toBe(403);
    const grant = await app.inject({
      method: 'PUT', url: `/api/admin/users/${fan.user.id}/permissions/role.manage`, headers: bearer(admin.token),
      payload: { effect: 'allow', reason: 'please' },
    });
    expect(grant.statusCode).toBe(403);
  });

  it('an admin can assign roles inside their own scope', async () => {
    const admin = await userWithRole('admin');
    const fan = await signupUser(app);
    expect((await assignRole(admin.token, fan.user.id, 'commentator')).statusCode).toBe(200);
  });

  it('nobody can change their own access', async () => {
    const admin = await userWithRole('admin');
    expect((await assignRole(admin.token, admin.user.id, 'match_manager')).statusCode).toBe(403);
    const rootId = (await me(root)).id;
    const res = await app.inject({
      method: 'PATCH', url: `/api/admin/users/${rootId}/status`, headers: bearer(root), payload: { status: 'disabled' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('an admin cannot touch a super admin', async () => {
    const admin = await userWithRole('admin');
    const rootId = (await me(root)).id;
    const res = await app.inject({
      method: 'PATCH', url: `/api/admin/users/${rootId}/status`, headers: bearer(admin.token), payload: { status: 'disabled' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('an admin cannot manage roles (role.manage is super admin only by default)', async () => {
    const admin = await userWithRole('admin');
    const res = await app.inject({
      method: 'POST', url: '/api/admin/roles', headers: bearer(admin.token),
      payload: { code: 'sneaky', name: 'Sneaky', permissions: ['role.manage'] },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('role management', () => {
  it('creates a custom role, edits its permissions and deletes it, all audited', async () => {
    const create = await app.inject({
      method: 'POST', url: '/api/admin/roles', headers: bearer(root),
      payload: { code: 'guest_commentator', name: 'Guest Commentator', permissions: ['commentary.write', 'chat.post'] },
    });
    expect(create.statusCode).toBe(201);
    expect(create.json().role.permissions).toEqual(['chat.post', 'commentary.write']);

    const dup = await app.inject({
      method: 'POST', url: '/api/admin/roles', headers: bearer(root), payload: { code: 'guest_commentator', name: 'x' },
    });
    expect(dup.statusCode).toBe(409);

    const fan = await signupUser(app);
    await assignRole(root, fan.user.id, 'guest_commentator');
    const set = await app.inject({
      method: 'PUT', url: '/api/admin/roles/guest_commentator/permissions', headers: bearer(root),
      payload: { permissions: ['commentary.write', 'commentary.edit'] },
    });
    expect(set.statusCode).toBe(200);
    expect((await me(fan.token)).permissions).toContain('commentary.edit');

    expect((await app.inject({ method: 'DELETE', url: '/api/admin/roles/guest_commentator', headers: bearer(root) })).statusCode).toBe(204);
    expect((await me(fan.token)).roles).toEqual(['fan']);

    const { rows } = await pool.query(
      `SELECT action FROM audit_logs WHERE entity_type = 'role' AND entity_id = 'guest_commentator' ORDER BY id`,
    );
    expect(rows.map((r) => r.action)).toEqual(['role.create', 'role.permissions.set', 'role.delete']);
  });

  it('rejects unknown permissions, and protects system roles', async () => {
    const bad = await app.inject({
      method: 'POST', url: '/api/admin/roles', headers: bearer(root),
      payload: { code: 'bad_role', name: 'Bad', permissions: ['does.not_exist'] },
    });
    expect(bad.statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/admin/roles/fan', headers: bearer(root) })).statusCode).toBe(403);
    const su = await app.inject({
      method: 'PUT', url: '/api/admin/roles/super_admin/permissions', headers: bearer(root), payload: { permissions: [] },
    });
    expect(su.statusCode).toBe(403);
  });
});

describe('audit log', () => {
  it('is readable with filters and keyset pagination', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/audit-logs?limit=2', headers: bearer(root) });
    expect(res.statusCode).toBe(200);
    const page1 = res.json();
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBe(page1.items[1].id);
    const page2 = (await app.inject({
      method: 'GET', url: `/api/admin/audit-logs?limit=2&before=${page1.nextCursor}`, headers: bearer(root),
    })).json();
    expect(page2.items[0].id).toBeLessThan(page1.nextCursor);

    const filtered = (await app.inject({
      method: 'GET', url: '/api/admin/audit-logs?action=auth.signup&limit=5', headers: bearer(root),
    })).json();
    expect(filtered.items.every((i: { action: string }) => i.action === 'auth.signup')).toBe(true);
  });

  it('cannot be modified or deleted, even directly in SQL', async () => {
    await expect(pool.query(`UPDATE audit_logs SET action = 'x'`)).rejects.toThrow(/append-only/);
    await expect(pool.query('DELETE FROM audit_logs')).rejects.toThrow(/append-only/);
  });
});
