import { randomBytes, randomUUID } from 'node:crypto';
import { isUniqueViolation } from '../db/client.js';
import type { Actor, UserRole } from '../domain.js';
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from '../lib/crypto.js';
import { badRequest, conflict, notFound, unauthorized } from '../lib/errors.js';
import type { AuditLog } from './audit.js';
import { iso, requireRole, type Context } from './util.js';

export interface SessionState {
  active: boolean;
  version: number;
  role: UserRole;
  orgId: string;
  platform: boolean;
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

function toMember(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as UserRole,
    active: Boolean(row.active),
    mustChangePassword: Boolean(row.must_change_password),
    lastLoginAt: iso(row.last_login_at),
    createdAt: iso(row.created_at)!,
  };
}

/** Readable temporary password: four groups of four, about 80 bits. */
function temporaryPassword(): string {
  return (randomBytes(15).toString('base64url').match(/.{4}/g) ?? []).slice(0, 4).join('-');
}

export class UserService {
  constructor(
    private readonly ctx: Context,
    private readonly audit: AuditLog,
  ) {}

  /** Checks credentials. Unknown e-mail addresses take as long as wrong passwords. */
  async login(email: string, password: string) {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT u.*, o.kind AS org_kind FROM users u JOIN organizations o ON o.id = u.org_id WHERE u.email = $1`,
      [email.trim().toLowerCase()],
    );
    const row = rows[0];
    const valid = await verifyPassword(password, row ? String(row.password_hash) : DUMMY_PASSWORD_HASH);
    if (!row || !valid || !row.active) throw unauthorized('The e-mail address or password is incorrect.');
    await this.ctx.db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [row.id]);
    await this.audit.record(
      this.ctx.db,
      { orgId: String(row.org_id), userId: String(row.id) },
      'user.signed_in',
      null,
    );
    return {
      userId: String(row.id),
      orgId: String(row.org_id),
      role: row.role as UserRole,
      version: Number(row.session_version),
      platform: row.org_kind === 'platform',
    };
  }

  async sessionState(userId: string): Promise<SessionState | null> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT u.active, u.session_version, u.role, u.org_id, o.kind
         FROM users u JOIN organizations o ON o.id = u.org_id WHERE u.id = $1`,
      [userId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      active: Boolean(row.active),
      version: Number(row.session_version),
      role: row.role as UserRole,
      orgId: String(row.org_id),
      platform: row.kind === 'platform',
    };
  }

  async me(userId: string): Promise<TeamMember> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>('SELECT * FROM users WHERE id = $1', [
      userId,
    ]);
    if (!rows[0]) throw notFound('User');
    return toMember(rows[0]);
  }

  async changePassword(actor: Actor, current: string, next: string): Promise<number> {
    const { rows } = await this.ctx.db.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [actor.userId],
    );
    if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) {
      throw badRequest('Your current password is incorrect.');
    }
    if (current === next) throw badRequest('Choose a password different from the current one.');
    const { rows: updated } = await this.ctx.db.query<{ session_version: number }>(
      `UPDATE users SET password_hash = $2, must_change_password = false, session_version = session_version + 1
        WHERE id = $1 RETURNING session_version`,
      [actor.userId, await hashPassword(next)],
    );
    await this.audit.record(this.ctx.db, actor, 'user.password_changed', null);
    return Number(updated[0]!.session_version);
  }

  /** Ends every session of the user, including the current one. */
  async signOutEverywhere(actor: Actor): Promise<void> {
    await this.ctx.db.query('UPDATE users SET session_version = session_version + 1 WHERE id = $1', [
      actor.userId,
    ]);
  }

  async team(actor: Actor): Promise<TeamMember[]> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      'SELECT * FROM users WHERE org_id = $1 ORDER BY created_at',
      [actor.orgId],
    );
    return rows.map(toMember);
  }

  /** Adds a member with a temporary password, shown once to the administrator who adds them. */
  async invite(
    actor: Actor,
    input: { name: string; email: string; role: UserRole },
  ): Promise<{ member: TeamMember; temporaryPassword: string }> {
    requireRole(actor, 'admin');
    const password = temporaryPassword();
    const id = randomUUID();
    try {
      await this.ctx.db.query(
        `INSERT INTO users (id, org_id, email, name, password_hash, role, must_change_password)
         VALUES ($1, $2, $3, $4, $5, $6, true)`,
        [
          id,
          actor.orgId,
          input.email.trim().toLowerCase(),
          input.name,
          await hashPassword(password),
          input.role,
        ],
      );
    } catch (error) {
      if (isUniqueViolation(error)) throw conflict('An account with this e-mail address already exists.');
      throw error;
    }
    await this.audit.record(this.ctx.db, actor, 'team.member_added', input.email, { role: input.role });
    return { member: await this.me(id), temporaryPassword: password };
  }

  async updateMember(
    actor: Actor,
    memberId: string,
    patch: { role?: UserRole; active?: boolean },
  ): Promise<TeamMember> {
    requireRole(actor, 'admin');
    if (memberId === actor.userId) throw badRequest('You cannot change your own role or access.');
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `UPDATE users SET role = COALESCE($3, role), active = COALESCE($4, active),
              session_version = session_version + CASE WHEN $4::boolean = false THEN 1 ELSE 0 END
        WHERE id = $1 AND org_id = $2 RETURNING *`,
      [memberId, actor.orgId, patch.role ?? null, patch.active ?? null],
    );
    if (!rows[0]) throw notFound('Team member');
    await this.audit.record(this.ctx.db, actor, 'team.member_updated', String(rows[0].email), patch);
    return toMember(rows[0]);
  }
}
