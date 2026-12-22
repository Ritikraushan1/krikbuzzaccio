import type { FastifyRequest } from 'fastify';
import type { Db } from '../../db/pool.js';

/** Who did it and from where. Built once per request. */
export interface AuditContext {
  actorUserId: number | null;
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | number | null;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
}

export function auditContext(req: FastifyRequest, actorUserId = req.auth?.id ?? null): AuditContext {
  return {
    actorUserId,
    ip: req.ip,
    userAgent: req.headers['user-agent']?.slice(0, 512),
    requestId: String(req.id),
  };
}

/** Pass the transaction client so the log row commits (or rolls back) together with the change. */
export async function recordAudit(db: Db, ctx: AuditContext, entry: AuditEntry): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, before, after, metadata, ip, user_agent, request_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      ctx.actorUserId,
      entry.action,
      entry.entityType,
      entry.entityId == null ? null : String(entry.entityId),
      entry.before === undefined ? null : JSON.stringify(entry.before),
      entry.after === undefined ? null : JSON.stringify(entry.after),
      JSON.stringify(entry.metadata ?? {}),
      ctx.ip ?? null,
      ctx.userAgent ?? null,
      ctx.requestId ?? null,
    ],
  );
}

export interface AuditQuery {
  actorUserId?: number;
  action?: string;
  entityType?: string;
  entityId?: string;
  beforeId?: number;
  limit: number;
}

/** Newest first, keyset-paginated by id (pass nextCursor back as beforeId). */
export async function listAuditLogs(db: Db, q: AuditQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (q.actorUserId !== undefined) add('a.actor_user_id = ?', q.actorUserId);
  if (q.action) add('a.action = ?', q.action);
  if (q.entityType) add('a.entity_type = ?', q.entityType);
  if (q.entityId) add('a.entity_id = ?', q.entityId);
  if (q.beforeId !== undefined) add('a.id < ?', q.beforeId);
  params.push(q.limit + 1);

  const { rows } = await db.query(
    `SELECT a.id, a.actor_user_id AS "actorUserId", u.email AS "actorEmail", a.action,
            a.entity_type AS "entityType", a.entity_id AS "entityId", a.before, a.after, a.metadata,
            a.ip, a.user_agent AS "userAgent", a.request_id AS "requestId", a.created_at AS "createdAt"
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY a.id DESC
      LIMIT $${params.length}`,
    params,
  );
  const hasMore = rows.length > q.limit;
  const items = hasMore ? rows.slice(0, q.limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
}
