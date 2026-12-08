import { canonicalHash, didWeb, type IssuerTrust } from '@credseal/core';
import { randomBytes, randomUUID } from 'node:crypto';
import { isUniqueViolation } from '../db/client.js';
import type { Actor, OrgKind, OrgStatus } from '../domain.js';
import { hashPassword } from '../lib/crypto.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import type { AuditLog } from './audit.js';
import type { SigningKeyService } from './keys.js';
import type { Ledger } from './ledger.js';
import { iso, requirePlatform, requireRole, slugify, type Context } from './util.js';

export interface Organization {
  id: string;
  slug: string;
  did: string;
  name: string;
  kind: OrgKind;
  status: OrgStatus;
  website: string | null;
  contactEmail: string | null;
  country: string | null;
  accreditation: string | null;
  registrationNumber: string | null;
  description: string | null;
  hasLogo: boolean;
  logoUrl: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface OrganizationProfile {
  name: string;
  kind: Exclude<OrgKind, 'platform'>;
  website?: string | null;
  contactEmail?: string | null;
  country?: string | null;
  accreditation?: string | null;
  registrationNumber?: string | null;
  description?: string | null;
}

const RESERVED_SLUGS = new Set(['admin', 'api', 'platform', 'credseal', 'www', 'issuers', 'verify', 'docs']);
const LOGO_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
const MAX_LOGO_BYTES = 300 * 1024;

export class OrganizationService {
  constructor(
    private readonly ctx: Context,
    private readonly keys: SigningKeyService,
    private readonly ledger: Ledger,
    private readonly audit: AuditLog,
  ) {}

  private didPrefix(): string {
    return `${didWeb(this.ctx.config.publicUrl, ['issuers'])}:`;
  }

  toOrganization(row: Record<string, unknown>): Organization {
    const slug = String(row.slug);
    return {
      id: String(row.id),
      slug,
      did: this.keys.did(slug),
      name: String(row.name),
      kind: row.kind as OrgKind,
      status: row.status as OrgStatus,
      website: (row.website as string | null) ?? null,
      contactEmail: (row.contact_email as string | null) ?? null,
      country: (row.country as string | null) ?? null,
      accreditation: (row.accreditation as string | null) ?? null,
      registrationNumber: (row.registration_number as string | null) ?? null,
      description: (row.description as string | null) ?? null,
      hasLogo: Boolean(row.logo),
      logoUrl: row.logo ? `${this.ctx.config.publicUrl}/v1/issuers/${slug}/logo` : null,
      reviewNote: (row.review_note as string | null) ?? null,
      reviewedAt: iso(row.reviewed_at),
      createdAt: iso(row.created_at)!,
    };
  }

  async get(id: string): Promise<Organization> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      'SELECT * FROM organizations WHERE id = $1',
      [id],
    );
    if (!rows[0]) throw notFound('Organization');
    return this.toOrganization(rows[0]);
  }

  async bySlug(slug: string): Promise<Organization> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      "SELECT * FROM organizations WHERE slug = $1 AND kind <> 'platform'",
      [slug],
    );
    if (!rows[0]) throw notFound('Issuer');
    return this.toOrganization(rows[0]);
  }

  /**
   * Self-service onboarding: creates the issuer, its first administrator and its first signing key.
   * The issuer starts `pending` until a platform administrator verifies who it is (unless
   * ISSUER_APPROVAL_REQUIRED=false).
   */
  async register(input: {
    organization: OrganizationProfile & { slug?: string };
    admin: { name: string; email: string; password: string };
  }): Promise<{ organization: Organization; userId: string }> {
    const slug = input.organization.slug ?? slugify(input.organization.name);
    const finalSlug = slug.length >= 3 ? slug : `issuer-${randomBytes(3).toString('hex')}`;
    if (RESERVED_SLUGS.has(finalSlug)) throw badRequest('This short name is reserved. Choose another one.');
    const orgId = randomUUID();
    const userId = randomUUID();
    const status: OrgStatus = this.ctx.config.issuerApprovalRequired ? 'pending' : 'verified';
    const passwordHash = await hashPassword(input.admin.password);
    try {
      await this.ctx.db.transaction(async (tx) => {
        const p = input.organization;
        await tx.query(
          `INSERT INTO organizations (id, slug, name, kind, status, website, contact_email, country, accreditation,
                                      registration_number, description)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            orgId,
            finalSlug,
            p.name,
            p.kind,
            status,
            p.website ?? null,
            p.contactEmail ?? input.admin.email.toLowerCase(),
            p.country ?? null,
            p.accreditation ?? null,
            p.registrationNumber ?? null,
            p.description ?? null,
          ],
        );
        await tx.query(
          `INSERT INTO users (id, org_id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5, 'admin')`,
          [userId, orgId, input.admin.email.toLowerCase(), input.admin.name, passwordHash],
        );
        await this.keys.create(tx, { id: orgId, slug: finalSlug });
        await this.ledger.append(tx, {
          type: 'issuer.registered',
          subject: this.keys.did(finalSlug),
          issuer: this.keys.did(finalSlug),
          payloadHash: canonicalHash({ name: p.name, kind: p.kind }),
        });
        await this.audit.record(tx, { orgId, userId }, 'organization.registered', finalSlug);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const detail = String((error as { detail?: string }).detail ?? (error as Error).message);
        throw conflict(
          detail.includes('email')
            ? 'An account with this e-mail address already exists.'
            : 'This short name is taken. Choose another one.',
        );
      }
      throw error;
    }
    return { organization: await this.get(orgId), userId };
  }

  async update(actor: Actor, patch: Partial<Omit<OrganizationProfile, 'kind'>>): Promise<Organization> {
    requireRole(actor, 'admin');
    const columns: Record<string, string> = {
      name: 'name',
      website: 'website',
      contactEmail: 'contact_email',
      country: 'country',
      accreditation: 'accreditation',
      registrationNumber: 'registration_number',
      description: 'description',
    };
    const sets: string[] = [];
    const params: unknown[] = [actor.orgId];
    for (const [key, column] of Object.entries(columns)) {
      const value = patch[key as keyof typeof patch];
      if (value !== undefined) sets.push(`${column} = $${params.push(value)}`);
    }
    if (sets.length) {
      await this.ctx.db.transaction(async (tx) => {
        await tx.query(`UPDATE organizations SET ${sets.join(', ')} WHERE id = $1`, params);
        await this.audit.record(tx, actor, 'organization.updated', null, { fields: Object.keys(patch) });
      });
    }
    return this.get(actor.orgId);
  }

  async setLogo(actor: Actor, dataUrl: string | null): Promise<Organization> {
    requireRole(actor, 'admin');
    if (dataUrl !== null) {
      if (!LOGO_PATTERN.test(dataUrl)) throw badRequest('The logo must be a PNG, JPEG or WebP image.');
      const bytes = Buffer.byteLength(dataUrl.split(',')[1]!, 'base64');
      if (bytes > MAX_LOGO_BYTES) throw badRequest('The logo must be smaller than 300 KB.');
    }
    await this.ctx.db.query('UPDATE organizations SET logo = $2 WHERE id = $1', [actor.orgId, dataUrl]);
    return this.get(actor.orgId);
  }

  async logo(slug: string): Promise<{ type: string; data: Buffer }> {
    const { rows } = await this.ctx.db.query<{ logo: string | null }>(
      'SELECT logo FROM organizations WHERE slug = $1',
      [slug],
    );
    const logo = rows[0]?.logo;
    if (!logo) throw notFound('Logo');
    const [header, data] = logo.split(',');
    return { type: header!.slice(5, header!.indexOf(';')), data: Buffer.from(data!, 'base64') };
  }

  /** What verifiers are told about an issuer DID hosted on this platform. */
  async trustByDid(did: string): Promise<IssuerTrust | null> {
    const prefix = this.didPrefix();
    if (!did.startsWith(prefix)) return null;
    const slug = decodeURIComponent(did.slice(prefix.length));
    const { rows } = await this.ctx.db.query<Record<string, string | null>>(
      "SELECT name, status, website, accreditation FROM organizations WHERE slug = $1 AND kind <> 'platform'",
      [slug],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      name: row.name!,
      status: row.status as IssuerTrust['status'],
      website: row.website,
      accreditation: row.accreditation,
    };
  }

  /** The slug of an issuer DID hosted here, or null for anyone else's DID. */
  localSlug(did: string): string | null {
    const prefix = this.didPrefix();
    if (!did.startsWith(prefix)) return null;
    const slug = decodeURIComponent(did.slice(prefix.length));
    return /^[a-z0-9-]+$/.test(slug) ? slug : null;
  }

  /** Public directory of verified issuers. */
  async directory(): Promise<(Organization & { credentialsIssued: number })[]> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT o.*, (SELECT count(*)::int FROM credentials c WHERE c.org_id = o.id) AS issued
         FROM organizations o WHERE o.status = 'verified' AND o.kind <> 'platform' ORDER BY o.name`,
    );
    return rows.map((row) => ({ ...this.toOrganization(row), credentialsIssued: Number(row.issued) }));
  }

  async listForReview(actor: Actor, status?: OrgStatus) {
    requirePlatform(actor);
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT o.*,
              (SELECT count(*)::int FROM credentials c WHERE c.org_id = o.id) AS issued,
              (SELECT count(*)::int FROM users u WHERE u.org_id = o.id) AS members
         FROM organizations o
        WHERE o.kind <> 'platform' ${status ? 'AND o.status = $1' : ''}
        ORDER BY CASE o.status WHEN 'pending' THEN 0 WHEN 'suspended' THEN 1 ELSE 2 END, o.created_at DESC`,
      status ? [status] : [],
    );
    return rows.map((row) => ({
      ...this.toOrganization(row),
      credentialsIssued: Number(row.issued),
      members: Number(row.members),
    }));
  }

  async review(actor: Actor, orgId: string, status: OrgStatus, note: string | null): Promise<Organization> {
    requirePlatform(actor);
    const org = await this.get(orgId);
    if (org.kind === 'platform') throw new AppError(400, 'BAD_REQUEST', 'The platform cannot review itself.');
    await this.ctx.db.transaction(async (tx) => {
      await tx.query(
        'UPDATE organizations SET status = $2, review_note = $3, reviewed_at = now() WHERE id = $1',
        [orgId, status, note],
      );
      await this.ledger.append(tx, {
        type: `issuer.${status}`,
        subject: org.did,
        issuer: org.did,
        payloadHash: canonicalHash({ status, note }),
      });
      await this.audit.record(tx, actor, `issuer.${status}`, org.slug, { note });
      await this.audit.record(tx, { orgId, userId: actor.userId }, `issuer.${status}`, org.slug, { note });
    });
    return this.get(orgId);
  }
}
