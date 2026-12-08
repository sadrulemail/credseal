import type { Queryable } from '../db/client.js';
import type { Actor } from '../domain.js';
import { iso, type Context } from './util.js';

export interface AuditEntry {
  id: number;
  action: string;
  target: string | null;
  details: unknown;
  userName: string | null;
  createdAt: string;
}

/** The organisation's activity log: who did what, for the console and for compliance reviews. */
export class AuditLog {
  constructor(private readonly ctx: Context) {}

  async record(
    q: Queryable,
    actor: Pick<Actor, 'orgId' | 'userId'> | null,
    action: string,
    target: string | null,
    details?: Record<string, unknown>,
  ): Promise<void> {
    await q.query(
      'INSERT INTO audit_log (org_id, user_id, action, target, details) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [actor?.orgId ?? null, actor?.userId ?? null, action, target, details ? JSON.stringify(details) : null],
    );
  }

  async list(orgId: string, limit = 50): Promise<AuditEntry[]> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT a.id, a.action, a.target, a.details, a.created_at, u.name AS user_name
         FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
        WHERE a.org_id = $1 ORDER BY a.id DESC LIMIT $2`,
      [orgId, limit],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      action: String(row.action),
      target: (row.target as string | null) ?? null,
      details: row.details ?? null,
      userName: (row.user_name as string | null) ?? null,
      createdAt: iso(row.created_at)!,
    }));
  }
}
