import pg from 'pg';
import { config } from '../config.js';

// BIGINT/BIGSERIAL ids come back as strings by default; ours stay well inside Number range.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 20 });

export type Db = pg.Pool | pg.PoolClient;

/** Runs fn inside a transaction; commits on success, rolls back on any error. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export const isUniqueViolation = (err: unknown) => (err as { code?: string })?.code === '23505';
