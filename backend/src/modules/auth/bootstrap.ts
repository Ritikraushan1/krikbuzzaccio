import { withTransaction } from '../../db/pool.js';
import { hashPassword } from '../../lib/password.js';
import { recordAudit } from '../audit/audit.service.js';
import { normalizeEmail } from './auth.service.js';

/**
 * Ensures the configured bootstrap account exists and holds super_admin.
 * Idempotent: never changes an existing user's password.
 */
export async function ensureSuperAdmin(emailRaw: string, password: string, log: (msg: string) => void) {
  if (!emailRaw || !password) return;
  const email = normalizeEmail(emailRaw);
  await withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(727002)'); // two instances booting together
    let { rows } = await client.query('SELECT id FROM users WHERE lower(email) = $1', [email]);
    let created = false;
    if (!rows[0]) {
      ({ rows } = await client.query(
        `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, 'Super Admin') RETURNING id`,
        [email, await hashPassword(password)],
      ));
      created = true;
    }
    const userId: number = rows[0].id;
    const { rowCount } = await client.query(
      `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = 'super_admin'
       ON CONFLICT DO NOTHING`,
      [userId],
    );
    if (created || rowCount) {
      await recordAudit(client, { actorUserId: null }, {
        action: 'system.super_admin.bootstrap', entityType: 'user', entityId: userId,
        metadata: { email, created },
      });
      log(`super admin ensured for ${email}`);
    }
  });
}
