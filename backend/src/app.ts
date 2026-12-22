import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { config } from './config.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { rbacRoutes } from './modules/rbac/rbac.routes.js';

export async function buildApp() {
  const app = Fastify({
    logger: config.env !== 'test',
    // Trust exactly N proxy hops (nginx) so X-Forwarded-For can't be spoofed past them.
    trustProxy: (_addr: string, hop: number) => hop < config.trustProxyHops,
    bodyLimit: 64 * 1024,
  });

  // Per-route limits only (opt-in via route config). In-memory for now; Redis store when we scale out.
  await app.register(rateLimit, { global: false });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const { statusCode: status, message } = err as { statusCode?: number; message?: string };
    if (status && status >= 400 && status < 500) {
      return reply.code(status).send({ error: { code: status === 429 ? 'rate_limited' : 'bad_request', message } });
    }
    req.log.error(err);
    return reply.code(500).send({ error: { code: 'internal', message: 'Something went wrong' } });
  });

  app.get('/api/health', async () => ({ status: 'ok' }));
  await app.register(authRoutes);
  await app.register(rbacRoutes);

  return app;
}
