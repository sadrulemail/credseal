import {
  buildCredential,
  canonicalHash,
  csvCell,
  formatCode,
  generateVerificationCode,
  isoSeconds,
  signDocument,
  statusListEntry,
  type JsonObject,
} from '@credseal/core';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Queryable } from '../db/client.js';
import { REVOCATION_REASONS, type Actor, type RevocationReason } from '../domain.js';
import { AppError, badRequest, notFound } from '../lib/errors.js';
import type { AuditLog } from './audit.js';
import type { SigningKeyService } from './keys.js';
import type { Ledger, LedgerEntry } from './ledger.js';
import type { OrganizationService } from './organizations.js';
import type { StatusListService } from './status-lists.js';
import { toTemplate } from './templates.js';
import { addMonths, iso, requireRole, type Context } from './util.js';

export interface RecipientInput {
  name: string;
  email?: string | null;
  learnerId?: string | null;
  grade?: string | null;
  /** `YYYY-MM-DD` */
  completedOn?: string | null;
  /** `YYYY-MM-DD`; defaults to the moment of issue. */
  validFrom?: string | null;
  /** `YYYY-MM-DD`; defaults to the template's validity period, if it has one. */
  validUntil?: string | null;
}

export type CredentialStatus = 'active' | 'revoked' | 'expired';

export interface CredentialView {
  id: string;
  code: string;
  formattedCode: string;
  verifyUrl: string;
  recipientName: string;
  recipientEmail: string | null;
  learnerId: string | null;
  grade: string | null;
  completedOn: string | null;
  validFrom: string;
  validUntil: string | null;
  status: CredentialStatus;
  revokedAt: string | null;
  revocationReason: RevocationReason | null;
  revocationNote: string | null;
  template: { id: string; name: string; achievementType: string };
  batch: { id: string; name: string } | null;
  issuedBy: string | null;
  verifications: number;
  lastVerifiedAt: string | null;
  createdAt: string;
}

export interface CredentialFilters {
  q?: string;
  status?: CredentialStatus;
  templateId?: string;
  batchId?: string;
}

const EFFECTIVE_STATUS = `CASE WHEN c.status = 'revoked' THEN 'revoked'
  WHEN c.valid_until IS NOT NULL AND c.valid_until < now() THEN 'expired' ELSE 'active' END`;

const SELECT_VIEW = `
  SELECT c.*, ${EFFECTIVE_STATUS} AS effective_status, t.name AS template_name, t.achievement_type,
         b.name AS batch_name, u.name AS issuer_name,
         (SELECT count(*)::int FROM verification_events v WHERE v.credential_id = c.id) AS verifications,
         (SELECT max(v.created_at) FROM verification_events v WHERE v.credential_id = c.id) AS last_verified_at
    FROM credentials c
    JOIN templates t ON t.id = c.template_id
    LEFT JOIN batches b ON b.id = c.batch_id
    LEFT JOIN users u ON u.id = c.issued_by`;

function startOfDay(date: string): string {
  return `${date}T00:00:00Z`;
}

function endOfDay(date: string): string {
  return `${date}T23:59:59Z`;
}

export class CredentialService {
  constructor(
    private readonly ctx: Context,
    private readonly organizations: OrganizationService,
    private readonly keys: SigningKeyService,
    private readonly statusLists: StatusListService,
    private readonly ledger: Ledger,
    private readonly audit: AuditLog,
  ) {}

  verifyUrl(code: string): string {
    return `${this.ctx.config.publicUrl}/v/${code}`;
  }

  private toView(row: Record<string, unknown>): CredentialView {
    const code = String(row.code);
    return {
      id: String(row.id),
      code,
      formattedCode: formatCode(code),
      verifyUrl: this.verifyUrl(code),
      recipientName: String(row.recipient_name),
      recipientEmail: (row.recipient_email as string | null) ?? null,
      learnerId: (row.learner_id as string | null) ?? null,
      grade: (row.grade as string | null) ?? null,
      completedOn: (row.completed_on as string | null) ?? null,
      validFrom: iso(row.valid_from)!,
      validUntil: iso(row.valid_until),
      status: row.effective_status as CredentialStatus,
      revokedAt: iso(row.revoked_at),
      revocationReason: (row.revocation_reason as RevocationReason | null) ?? null,
      revocationNote: (row.revocation_note as string | null) ?? null,
      template: {
        id: String(row.template_id),
        name: String(row.template_name),
        achievementType: String(row.achievement_type),
      },
      batch: row.batch_id ? { id: String(row.batch_id), name: String(row.batch_name) } : null,
      issuedBy: (row.issuer_name as string | null) ?? null,
      verifications: Number(row.verifications ?? 0),
      lastVerifiedAt: iso(row.last_verified_at),
      createdAt: iso(row.created_at)!,
    };
  }

  /**
   * Issues one or more credentials from a template, atomically: each is built as a W3C VC 2.0 /
   * Open Badges 3.0 credential, given a status list index, signed with the issuer's active
   * Ed25519 key and recorded in the transparency ledger. Either all are issued or none.
   */
  async issue(
    actor: Actor,
    input: {
      templateId: string;
      recipients: RecipientInput[];
      batchName?: string | null;
      source: 'single' | 'csv' | 'api';
    },
  ): Promise<{ batchId: string | null; credentials: CredentialView[] }> {
    requireRole(actor, 'admin', 'issuer');
    const org = await this.organizations.get(actor.orgId);
    if (org.status === 'suspended') {
      throw new AppError(
        403,
        'ISSUER_SUSPENDED',
        'Your organisation is suspended and cannot issue credentials.',
      );
    }
    if (org.status !== 'verified' && this.ctx.config.issuerApprovalRequired) {
      throw new AppError(
        403,
        'ISSUER_NOT_VERIFIED',
        'Your organisation is awaiting verification. You can issue credentials once it is approved.',
      );
    }
    if (!input.recipients.length) throw badRequest('Add at least one recipient.');
    if (input.recipients.length > this.ctx.config.maxBatchSize) {
      throw badRequest(`A batch can hold at most ${this.ctx.config.maxBatchSize} recipients.`);
    }
    const { rows: templateRows } = await this.ctx.db.query<Record<string, unknown>>(
      'SELECT * FROM templates WHERE id = $1 AND org_id = $2',
      [input.templateId, actor.orgId],
    );
    if (!templateRows[0]) throw notFound('Template');
    const template = toTemplate(templateRows[0]);
    if (template.archived) throw badRequest('This template is archived. Restore it to issue from it.');

    const publicUrl = this.ctx.config.publicUrl;
    const ids = await this.ctx.db.transaction(async (tx) => {
      const key = await this.keys.active(tx, org);
      const allocations = await this.statusLists.allocate(tx, org, input.recipients.length);
      const codes = await this.uniqueCodes(tx, input.recipients.length);
      let batchId: string | null = null;
      if (input.source !== 'single' || input.recipients.length > 1) {
        batchId = randomUUID();
        await tx.query(
          `INSERT INTO batches (id, org_id, template_id, name, source, count, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            batchId,
            org.id,
            template.id,
            input.batchName?.trim() || `${template.name} · ${new Date().toISOString().slice(0, 10)}`,
            input.source === 'csv' ? 'csv' : 'api',
            input.recipients.length,
            actor.userId,
          ],
        );
      }
      const issuedIds: string[] = [];
      for (const [i, recipient] of input.recipients.entries()) {
        const code = codes[i]!;
        const allocation = allocations[i]!;
        const validFrom = recipient.validFrom ? startOfDay(recipient.validFrom) : isoSeconds();
        const validUntil = recipient.validUntil
          ? endOfDay(recipient.validUntil)
          : template.validityMonths
            ? isoSeconds(addMonths(new Date(validFrom), template.validityMonths))
            : undefined;
        if (validUntil && validUntil <= validFrom) {
          throw badRequest(`Row ${i + 1}: the expiry date must be after the start date.`);
        }
        const unsigned = buildCredential({
          id: this.verifyUrl(code),
          issuer: {
            id: org.did,
            name: org.name,
            ...(org.website ? { url: org.website } : {}),
            ...(org.logoUrl ? { image: org.logoUrl } : {}),
          },
          validFrom,
          ...(validUntil ? { validUntil } : {}),
          recipient: {
            name: recipient.name.trim(),
            ...(recipient.email ? { email: recipient.email } : {}),
            ...(recipient.learnerId ? { learnerId: recipient.learnerId.trim() } : {}),
          },
          emailSalt: randomBytes(12).toString('base64url'),
          achievement: {
            id: `${publicUrl}/v1/achievements/${template.id}`,
            type: template.achievementType,
            name: template.name,
            description: template.description,
            ...(template.criteria ? { criteria: template.criteria } : {}),
            ...(template.fieldOfStudy ? { fieldOfStudy: template.fieldOfStudy } : {}),
            ...(template.credits !== null ? { creditsAvailable: template.credits } : {}),
          },
          ...(recipient.grade ? { grade: recipient.grade.trim() } : {}),
          ...(recipient.completedOn ? { completedOn: recipient.completedOn } : {}),
          credentialStatus: statusListEntry({
            listUrl: allocation.listUrl,
            index: allocation.index,
            purpose: 'revocation',
          }),
        });
        const signed = signDocument(unsigned, key.secretKey, { verificationMethod: key.verificationMethod });
        const contentHash = canonicalHash(signed);
        const id = randomUUID();
        await tx.query(
          `INSERT INTO credentials (id, org_id, template_id, batch_id, code, recipient_name, recipient_email, learner_id,
                                    grade, completed_on, valid_from, valid_until, status_list_id, status_index,
                                    document, content_hash, key_id, issued_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17, $18)`,
          [
            id,
            org.id,
            template.id,
            batchId,
            code,
            recipient.name.trim(),
            recipient.email?.trim().toLowerCase() || null,
            recipient.learnerId?.trim() || null,
            recipient.grade?.trim() || null,
            recipient.completedOn || null,
            validFrom,
            validUntil ?? null,
            allocation.listId,
            allocation.index,
            JSON.stringify(signed),
            contentHash,
            key.id,
            actor.userId,
          ],
        );
        await this.ledger.append(tx, {
          type: 'credential.issued',
          subject: code,
          issuer: org.did,
          payloadHash: contentHash,
        });
        issuedIds.push(id);
      }
      await this.audit.record(
        tx,
        actor,
        input.recipients.length === 1 ? 'credential.issued' : 'credentials.issued',
        input.recipients.length === 1 ? codes[0]! : `${input.recipients.length} credentials`,
        {
          template: template.name,
          source: input.source,
          ...(actor.apiKeyId ? { apiKey: actor.apiKeyId } : {}),
        },
      );
      return { batchId, issuedIds };
    });

    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `${SELECT_VIEW} WHERE c.id = ANY($1::uuid[]) ORDER BY c.recipient_name`,
      [ids.issuedIds],
    );
    return { batchId: ids.batchId, credentials: rows.map((row) => this.toView(row)) };
  }

  private async uniqueCodes(tx: Queryable, count: number): Promise<string[]> {
    const codes = new Set<string>();
    while (codes.size < count) {
      const candidates = Array.from({ length: count - codes.size }, generateVerificationCode);
      const { rows } = await tx.query<{ code: string }>(
        'SELECT code FROM credentials WHERE code = ANY($1::text[])',
        [candidates],
      );
      const taken = new Set(rows.map((row) => row.code));
      for (const code of candidates) if (!taken.has(code)) codes.add(code);
    }
    return [...codes];
  }

  private filterSql(actor: Actor, filters: CredentialFilters): { where: string; params: unknown[] } {
    const params: unknown[] = [actor.orgId];
    const where = ['c.org_id = $1'];
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
      const code = filters.q.toUpperCase().replace(/[\s-]/g, '');
      where.push(
        `(c.recipient_name ILIKE $${params.push(term)} OR c.recipient_email ILIKE $${params.length}
          OR c.learner_id ILIKE $${params.length} OR c.code = $${params.push(code)})`,
      );
    }
    if (filters.status) where.push(`${EFFECTIVE_STATUS} = $${params.push(filters.status)}`);
    if (filters.templateId) where.push(`c.template_id = $${params.push(filters.templateId)}`);
    if (filters.batchId) where.push(`c.batch_id = $${params.push(filters.batchId)}`);
    return { where: where.join(' AND '), params };
  }

  async list(
    actor: Actor,
    filters: CredentialFilters & { page: number; pageSize: number },
  ): Promise<{ items: CredentialView[]; total: number; page: number; pageSize: number }> {
    const { where, params } = this.filterSql(actor, filters);
    const { rows: count } = await this.ctx.db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM credentials c WHERE ${where}`,
      params,
    );
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `${SELECT_VIEW} WHERE ${where} ORDER BY c.created_at DESC, c.recipient_name
        LIMIT ${filters.pageSize} OFFSET ${(filters.page - 1) * filters.pageSize}`,
      params,
    );
    return {
      items: rows.map((row) => this.toView(row)),
      total: count[0]?.n ?? 0,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async get(
    actor: Actor,
    id: string,
  ): Promise<
    CredentialView & {
      document: JsonObject;
      ledger: LedgerEntry[];
      events: { method: string; verdict: string; createdAt: string }[];
    }
  > {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `${SELECT_VIEW} WHERE c.id = $1 AND c.org_id = $2`,
      [id, actor.orgId],
    );
    const row = rows[0];
    if (!row) throw notFound('Credential');
    const { rows: events } = await this.ctx.db.query<Record<string, unknown>>(
      'SELECT method, verdict, created_at FROM verification_events WHERE credential_id = $1 ORDER BY id DESC LIMIT 25',
      [id],
    );
    return {
      ...this.toView(row),
      document: row.document as JsonObject,
      ledger: await this.ledger.forSubject(String(row.code)),
      events: events.map((event) => ({
        method: String(event.method),
        verdict: String(event.verdict),
        createdAt: iso(event.created_at)!,
      })),
    };
  }

  /** Revokes a credential: sets its status list bit, re-signs the list and records it in the ledger. */
  async revoke(
    actor: Actor,
    id: string,
    reason: RevocationReason,
    note: string | null,
  ): Promise<CredentialView> {
    requireRole(actor, 'admin');
    const org = await this.organizations.get(actor.orgId);
    await this.ctx.db.transaction(async (tx) => {
      const { rows } = await tx.query<{
        code: string;
        status: string;
        status_list_id: string;
        status_index: number;
      }>(
        'SELECT code, status, status_list_id, status_index FROM credentials WHERE id = $1 AND org_id = $2 FOR UPDATE',
        [id, actor.orgId],
      );
      const row = rows[0];
      if (!row) throw notFound('Credential');
      if (row.status === 'revoked') throw badRequest('This credential is already revoked.');
      const revokedAt = new Date().toISOString();
      await tx.query(
        `UPDATE credentials SET status = 'revoked', revoked_at = $2, revocation_reason = $3, revocation_note = $4,
                revoked_by = $5 WHERE id = $1`,
        [id, revokedAt, reason, note, actor.userId],
      );
      await this.statusLists.setRevoked(tx, org, row.status_list_id, row.status_index);
      await this.ledger.append(tx, {
        type: 'credential.revoked',
        subject: row.code,
        issuer: org.did,
        payloadHash: canonicalHash({ code: row.code, reason, revokedAt }),
      });
      await this.audit.record(tx, actor, 'credential.revoked', row.code, { reason });
    });
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(`${SELECT_VIEW} WHERE c.id = $1`, [id]);
    return this.toView(rows[0]!);
  }

  async exportCsv(actor: Actor, filters: CredentialFilters): Promise<string> {
    const { where, params } = this.filterSql(actor, filters);
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `${SELECT_VIEW} WHERE ${where} ORDER BY c.created_at DESC LIMIT 50000`,
      params,
    );
    const header = [
      'code',
      'recipient_name',
      'recipient_email',
      'learner_id',
      'credential',
      'grade',
      'completed_on',
      'valid_from',
      'valid_until',
      'status',
      'verify_url',
      'verifications',
    ];
    const lines = rows.map((row) => {
      const view = this.toView(row);
      return [
        view.formattedCode,
        view.recipientName,
        view.recipientEmail,
        view.learnerId,
        view.template.name,
        view.grade,
        view.completedOn,
        view.validFrom,
        view.validUntil,
        view.status,
        view.verifyUrl,
        view.verifications,
      ]
        .map(csvCell)
        .join(',');
    });
    return [header.join(','), ...lines].join('\r\n') + '\r\n';
  }

  async batches(actor: Actor) {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT b.*, t.name AS template_name, u.name AS creator,
              (SELECT count(*)::int FROM credentials c WHERE c.batch_id = b.id AND c.status = 'revoked') AS revoked
         FROM batches b JOIN templates t ON t.id = b.template_id LEFT JOIN users u ON u.id = b.created_by
        WHERE b.org_id = $1 ORDER BY b.created_at DESC LIMIT 100`,
      [actor.orgId],
    );
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      source: String(row.source),
      count: Number(row.count),
      revoked: Number(row.revoked),
      template: { id: String(row.template_id), name: String(row.template_name) },
      createdBy: (row.creator as string | null) ?? null,
      createdAt: iso(row.created_at)!,
    }));
  }

  /** Everything the public verification page shows for a code. */
  async publicRecord(code: string) {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT c.id, c.org_id, c.code, c.document, c.status, c.revoked_at, c.revocation_reason, c.created_at,
              t.design, t.achievement_type, o.slug, o.name AS org_name, o.logo IS NOT NULL AS has_logo
         FROM credentials c JOIN templates t ON t.id = c.template_id JOIN organizations o ON o.id = c.org_id
        WHERE c.code = $1`,
      [code],
    );
    const row = rows[0];
    if (!row) return null;
    const reason = (row.revocation_reason as RevocationReason | null) ?? null;
    return {
      id: String(row.id),
      orgId: String(row.org_id),
      code: String(row.code),
      document: row.document as JsonObject,
      design: row.design,
      issuer: {
        slug: String(row.slug),
        name: String(row.org_name),
        logoUrl: row.has_logo ? `${this.ctx.config.publicUrl}/v1/issuers/${row.slug}/logo` : null,
      },
      revocation:
        row.status === 'revoked'
          ? { revokedAt: iso(row.revoked_at)!, reason: reason ? REVOCATION_REASONS[reason] : null }
          : null,
    };
  }
}
