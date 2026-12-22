import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';

export async function makeApp() {
  const app = await buildApp();
  await app.ready();
  return app;
}

export const uniqueEmail = (prefix = 'user') => `${prefix}-${randomUUID().slice(0, 8)}@test.local`;

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

export async function signupUser(app: FastifyInstance, overrides: Partial<{ email: string; name: string; password: string }> = {}) {
  const body = { email: uniqueEmail(), name: 'Test Fan', password: 'password-123', ...overrides };
  const res = await app.inject({ method: 'POST', url: '/api/auth/signup', payload: body });
  if (res.statusCode !== 201) throw new Error(`signup failed: ${res.statusCode} ${res.body}`);
  return { ...res.json(), password: body.password } as { token: string; user: { id: number; email: string; role: string; roles: string[]; permissions: string[] }; password: string };
}

export async function loginAs(app: FastifyInstance, email: string, password: string) {
  const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  if (res.statusCode !== 200) throw new Error(`login failed: ${res.statusCode} ${res.body}`);
  return res.json() as { token: string; user: { id: number; roles: string[]; permissions: string[] } };
}

export const loginSuperAdmin = (app: FastifyInstance) =>
  loginAs(app, process.env.SUPER_ADMIN_EMAIL!, process.env.SUPER_ADMIN_PASSWORD!);
