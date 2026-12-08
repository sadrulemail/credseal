import { randomBytes, randomUUID } from 'node:crypto';
import type { Actor, ApiKeyScope, UserRole } from '../domain.js';
import { notFound } from '../lib/errors.js';
import type { AuditLog } from './audit.js';
import { iso, requireRole, type Context } from './util.js';

export interface ApiKeyPrincipal {
  keyId: string;
  orgId: string;
  userId: string;
  role: UserRole;
  scopes: ApiKeyScope[];
}

export interface ApiKeyView {
  id: string;
  name: string;
  prefix: string;
  scopes: ApiKeyScope[];
  createdBy: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

const KEY_PREFIX = 'csk_';

/**
 * Organisation API keys for student information systems and LMS integrations. Only a keyed hash
 * is stored; the key itself is shown once. A key acts for the person who created it, limited to its
 * scopes, and stops working when that person loses access.
 */
export class ApiKeyService {
  constructor(
    private readonly ctx: Context,
    private readonly audit: AuditLog,
  ) {}

  static isApiKey(token: string): boolean {
    return token.startsWith(KEY_PREFIX);
  }

  async create(
    actor: Actor,
    name: string,
    scopes: ApiKeyScope[],
  ): Promise<{ key: string; apiKey: ApiKeyView }> {
    requireRole(actor, 'admin');
    const key = `${KEY_PREFIX}${randomBytes(32).toString('base64url')}`;
    const id = randomUUID();
    await this.ctx.db.query(
      `INSERT INTO api_keys (id, org_id, created_by, name, prefix, key_hash, scopes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        actor.orgId,
        actor.userId,
        name,
        key.slice(0, 12),
        this.ctx.vault.secretHash('api-key', key),
        scopes,
      ],
    );
    await this.audit.record(this.ctx.db, actor, 'api_key.created', name, { scopes });
    const apiKey = (await this.list(actor)).find((entry) => entry.id === id)!;
    return { key, apiKey };
  }

  async list(actor: Actor): Promise<ApiKeyView[]> {
    requireRole(actor, 'admin');
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT k.*, u.name AS creator FROM api_keys k LEFT JOIN users u ON u.id = k.created_by
        WHERE k.org_id = $1 ORDER BY k.created_at DESC`,
      [actor.orgId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      prefix: String(row.prefix),
      scopes: row.scopes as ApiKeyScope[],
      createdBy: (row.creator as string | null) ?? null,
      lastUsedAt: iso(row.last_used_at),
      revokedAt: iso(row.revoked_at),
      createdAt: iso(row.created_at)!,
    }));
  }

  async revoke(actor: Actor, id: string): Promise<void> {
    requireRole(actor, 'admin');
    const { rows } = await this.ctx.db.query<{ name: string }>(
      'UPDATE api_keys SET revoked_at = now() WHERE id = $1 AND org_id = $2 AND revoked_at IS NULL RETURNING name',
      [id, actor.orgId],
    );
    if (!rows[0]) throw notFound('API key');
    await this.audit.record(this.ctx.db, actor, 'api_key.revoked', rows[0].name);
  }

  async authenticate(key: string): Promise<ApiKeyPrincipal | null> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT k.id, k.org_id, k.scopes, u.id AS user_id, u.role, u.active
         FROM api_keys k JOIN users u ON u.id = k.created_by
        WHERE k.key_hash = $1 AND k.revoked_at IS NULL`,
      [this.ctx.vault.secretHash('api-key', key)],
    );
    const row = rows[0];
    if (!row || !row.active) return null;
    await this.ctx.db.query('UPDATE api_keys SET last_used_at = now() WHERE id = $1', [row.id]);
    return {
      keyId: String(row.id),
      orgId: String(row.org_id),
      userId: String(row.user_id),
      role: row.role as UserRole,
      scopes: row.scopes as ApiKeyScope[],
    };
  }
}
