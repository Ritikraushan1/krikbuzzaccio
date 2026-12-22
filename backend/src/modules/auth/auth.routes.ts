import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { config } from '../../config.js';
import { parse } from '../../lib/validate.js';
import { authenticate } from '../../plugins/auth.js';
import { auditContext } from '../audit/audit.service.js';
import { toPublicUser } from '../rbac/authz.js';
import { login, logoutAll, normalizeEmail, signup } from './auth.service.js';

const SignupBody = z.object({
  email: z.email().max(254),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  name: z.string().trim().min(1).max(60),
});

const LoginBody = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/signup', {
    config: { rateLimit: { max: config.signupRateLimitPerMinute, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    const body = parse(SignupBody, req.body);
    reply.code(201);
    return signup(body, auditContext(req, null));
  });

  app.post('/api/auth/login', {
    config: {
      rateLimit: {
        max: config.loginRateLimitPerMinute,
        timeWindow: '1 minute',
        // Runs after body parsing so the limit is per IP + email (brute force on one account).
        hook: 'preHandler',
        keyGenerator: (req: FastifyRequest) => {
          const email = (req.body as { email?: unknown } | undefined)?.email;
          return `${req.ip}:${typeof email === 'string' ? normalizeEmail(email) : ''}`;
        },
      },
    },
  }, async (req) => {
    const body = parse(LoginBody, req.body);
    return login(body, auditContext(req, null));
  });

  app.get('/api/auth/me', async (req) => {
    const user = await authenticate(req);
    return { user: toPublicUser(user) };
  });

  app.post('/api/auth/logout-all', async (req, reply) => {
    const user = await authenticate(req);
    await logoutAll(user, auditContext(req));
    reply.code(204);
  });
}
