// Fresh schema for every test run, then migrations + the bootstrap super admin.
export default async function setup() {
  const { pool } = await import('../src/db/pool.js');
  const { runMigrations } = await import('../src/db/migrate.js');
  const { ensureSuperAdmin } = await import('../src/modules/auth/bootstrap.js');
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await runMigrations(pool, () => {});
  await ensureSuperAdmin(process.env.SUPER_ADMIN_EMAIL!, process.env.SUPER_ADMIN_PASSWORD!, () => {});
  await pool.end();
}
