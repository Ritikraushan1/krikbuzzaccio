import { buildApp } from './app.js';
import { config } from './config.js';
import { runMigrations } from './db/migrate.js';
import { pool } from './db/pool.js';
import { ensureSuperAdmin } from './modules/auth/bootstrap.js';

const app = await buildApp();
await runMigrations(pool, (msg) => app.log.info(msg));
await ensureSuperAdmin(config.superAdminEmail, config.superAdminPassword, (msg) => app.log.info(msg));
await app.listen({ port: config.port, host: '0.0.0.0' });
