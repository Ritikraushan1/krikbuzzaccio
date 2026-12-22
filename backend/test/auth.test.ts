import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import { bearer, makeApp, signupUser, uniqueEmail } from './helpers.js';

let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
afterAll(async () => { await app.close(); });

describe('POST /api/auth/signup', () => {
  it('creates a fan and returns { token, user }', async () => {
    const email = uniqueEmail();
    const res = await app.inject({
      method: 'POST', url: '/api/auth/signup',
      payload: { email, password: 'password-123', name: 'Virat' },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(typeof body.token).toBe('string');
    expect(body.user).toMatchObject({ email, name: 'Virat', role: 'fan', roles: ['fan'] });
    expect(body.user.permissions).toEqual(['ask.use', 'chat.post', 'prediction.create']);
    expect(body.user).not.toHaveProperty('password_hash');
    expect(body.user).not.toHaveProperty('passwordHash');
  });

  it('ignores a role in the body (no self-promotion)', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/auth/signup',
      payload: { email: uniqueEmail(), password: 'password-123', name: 'Sneaky', role: 'admin', roles: ['super_admin'] },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().user.roles).toEqual(['fan']);
  });

  it('rejects a duplicate email case-insensitively with 409', async () => {
    const { user } = await signupUser(app);
    const res = await app.inject({
      method: 'POST', url: '/api/auth/signup',
      payload: { email: user.email.toUpperCase(), password: 'password-123', name: 'Dup' },
    });
    expect(res.statusCode).toBe(409);
  });

  it.each([
    [{ email: 'not-an-email', password: 'password-123', name: 'A' }],
    [{ email: uniqueEmail(), password: 'short', name: 'A' }],
    [{ email: uniqueEmail(), password: 'password-123', name: '' }],
    [{}],
  ])('rejects invalid input with 400: %j', async (payload) => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/signup', payload });
    expect(res.statusCode).toBe(400);
  });

  it('writes an auth.signup audit row', async () => {
    const { user } = await signupUser(app);
    const { rows } = await pool.query(
      `SELECT actor_user_id, after FROM audit_logs WHERE action = 'auth.signup' AND entity_id = $1`,
      [String(user.id)],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_user_id).toBe(user.id);
    expect(rows[0].after.roles).toEqual(['fan']);
  });
});

describe('POST /api/auth/login', () => {
  it('logs in with the right password', async () => {
    const { user, password } = await signupUser(app);
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ token: expect.any(String), user: { id: user.id, role: 'fan' } });
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    const { user } = await signupUser(app);
    const wrong = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: 'nope-nope-1' } });
    const unknown = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: uniqueEmail(), password: 'nope-nope-1' } });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json()).toEqual(unknown.json());
  });

  it('audits failed logins', async () => {
    const { user } = await signupUser(app);
    await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: 'wrong-pass-1' } });
    const { rows } = await pool.query(
      `SELECT actor_user_id, metadata FROM audit_logs WHERE action = 'auth.login.failed' AND entity_id = $1`,
      [String(user.id)],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_user_id).toBeNull();
    expect(rows[0].metadata).toMatchObject({ reason: 'bad_password' });
  });

  it('rate-limits repeated attempts on one account with 429', async () => {
    const { user } = await signupUser(app);
    const attempt = () =>
      app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: user.email, password: 'wrong-pass-1' } });
    for (let i = 0; i < 5; i++) expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(429);
  });
});

describe('Bearer auth', () => {
  it('GET /api/auth/me returns the current user', async () => {
    const { token, user } = await signupUser(app);
    const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(token) });
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ id: user.id, role: 'fan' });
  });

  it('rejects missing, malformed, tampered and expired tokens with 401', async () => {
    const { token, user } = await signupUser(app);
    const forged = jwt.sign({ tv: 0 }, 'some-other-secret', { subject: String(user.id), issuer: 'krikbuzz' });
    const expired = jwt.sign({ tv: 0 }, process.env.JWT_SECRET!, { subject: String(user.id), issuer: 'krikbuzz', expiresIn: -10 });
    const unsigned = jwt.sign({ tv: 0 }, '', { subject: String(user.id), issuer: 'krikbuzz', algorithm: 'none' });
    for (const headers of [{}, { authorization: token }, bearer(`${token}x`), bearer(forged), bearer(expired), bearer(unsigned)]) {
      const res = await app.inject({ method: 'GET', url: '/api/auth/me', headers });
      expect(res.statusCode).toBe(401);
    }
  });

  it('logout-all invalidates existing tokens', async () => {
    const { token } = await signupUser(app);
    expect((await app.inject({ method: 'POST', url: '/api/auth/logout-all', headers: bearer(token) })).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: '/api/auth/me', headers: bearer(token) })).statusCode).toBe(401);
  });
});
