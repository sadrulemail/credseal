import type { AchievementType } from '@credseal/core';
import { randomUUID } from 'node:crypto';
import type { Actor, CertificateDesign } from '../domain.js';
import { notFound } from '../lib/errors.js';
import type { AuditLog } from './audit.js';
import { iso, requireRole, type Context } from './util.js';

export interface TemplateInput {
  name: string;
  achievementType: AchievementType;
  description: string;
  criteria?: string | null;
  fieldOfStudy?: string | null;
  credits?: number | null;
  validityMonths?: number | null;
  design: CertificateDesign;
}

export interface Template extends Required<{ [K in keyof TemplateInput]: TemplateInput[K] | null }> {
  id: string;
  achievementType: AchievementType;
  name: string;
  description: string;
  design: CertificateDesign;
  archived: boolean;
  credentialsIssued: number;
  createdAt: string;
  updatedAt: string;
}

export function toTemplate(row: Record<string, unknown>): Template {
  return {
    id: String(row.id),
    name: String(row.name),
    achievementType: row.achievement_type as AchievementType,
    description: String(row.description),
    criteria: (row.criteria as string | null) ?? null,
    fieldOfStudy: (row.field_of_study as string | null) ?? null,
    credits: row.credits === null || row.credits === undefined ? null : Number(row.credits),
    validityMonths: row.validity_months === null ? null : Number(row.validity_months),
    design: row.design as CertificateDesign,
    archived: Boolean(row.archived),
    credentialsIssued: Number(row.issued ?? 0),
    createdAt: iso(row.created_at)!,
    updatedAt: iso(row.updated_at)!,
  };
}

/** Credential templates: what an achievement is (degree, certification, course) and how its certificate looks. */
export class TemplateService {
  constructor(
    private readonly ctx: Context,
    private readonly audit: AuditLog,
  ) {}

  async list(actor: Actor, includeArchived = false): Promise<Template[]> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT t.*, (SELECT count(*)::int FROM credentials c WHERE c.template_id = t.id) AS issued
         FROM templates t WHERE t.org_id = $1 ${includeArchived ? '' : 'AND NOT t.archived'}
        ORDER BY t.archived, t.name`,
      [actor.orgId],
    );
    return rows.map(toTemplate);
  }

  async get(actor: Pick<Actor, 'orgId'>, id: string): Promise<Template> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT t.*, (SELECT count(*)::int FROM credentials c WHERE c.template_id = t.id) AS issued
         FROM templates t WHERE t.id = $1 AND t.org_id = $2`,
      [id, actor.orgId],
    );
    if (!rows[0]) throw notFound('Template');
    return toTemplate(rows[0]);
  }

  /** The public definition of an achievement (its `id` in every credential resolves here). */
  async publicAchievement(id: string) {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT t.*, o.name AS issuer_name, o.slug FROM templates t JOIN organizations o ON o.id = t.org_id
        WHERE t.id = $1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw notFound('Achievement');
    const template = toTemplate(row);
    return {
      '@context': ['https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
      id: `${this.ctx.config.publicUrl}/v1/achievements/${template.id}`,
      type: ['Achievement'],
      achievementType: template.achievementType,
      name: template.name,
      description: template.description,
      criteria: { narrative: template.criteria ?? template.description },
      ...(template.fieldOfStudy ? { fieldOfStudy: template.fieldOfStudy } : {}),
      ...(template.credits !== null ? { creditsAvailable: template.credits } : {}),
      creator: { name: String(row.issuer_name), slug: String(row.slug) },
    };
  }

  async create(actor: Actor, input: TemplateInput): Promise<Template> {
    requireRole(actor, 'admin', 'issuer');
    const id = randomUUID();
    await this.ctx.db.query(
      `INSERT INTO templates (id, org_id, name, achievement_type, description, criteria, field_of_study, credits,
                              validity_months, design)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
      [
        id,
        actor.orgId,
        input.name,
        input.achievementType,
        input.description,
        input.criteria ?? null,
        input.fieldOfStudy ?? null,
        input.credits ?? null,
        input.validityMonths ?? null,
        JSON.stringify(input.design),
      ],
    );
    await this.audit.record(this.ctx.db, actor, 'template.created', input.name);
    return this.get(actor, id);
  }

  /** Edits apply to credentials issued from now on; issued credentials are signed and never change. */
  async update(actor: Actor, id: string, input: TemplateInput): Promise<Template> {
    requireRole(actor, 'admin', 'issuer');
    const { rows } = await this.ctx.db.query<{ id: string }>(
      `UPDATE templates SET name = $3, achievement_type = $4, description = $5, criteria = $6, field_of_study = $7,
              credits = $8, validity_months = $9, design = $10::jsonb, updated_at = now()
        WHERE id = $1 AND org_id = $2 RETURNING id`,
      [
        id,
        actor.orgId,
        input.name,
        input.achievementType,
        input.description,
        input.criteria ?? null,
        input.fieldOfStudy ?? null,
        input.credits ?? null,
        input.validityMonths ?? null,
        JSON.stringify(input.design),
      ],
    );
    if (!rows[0]) throw notFound('Template');
    await this.audit.record(this.ctx.db, actor, 'template.updated', input.name);
    return this.get(actor, id);
  }

  async setArchived(actor: Actor, id: string, archived: boolean): Promise<Template> {
    requireRole(actor, 'admin', 'issuer');
    const { rows } = await this.ctx.db.query<{ name: string }>(
      'UPDATE templates SET archived = $3, updated_at = now() WHERE id = $1 AND org_id = $2 RETURNING name',
      [id, actor.orgId, archived],
    );
    if (!rows[0]) throw notFound('Template');
    await this.audit.record(
      this.ctx.db,
      actor,
      archived ? 'template.archived' : 'template.restored',
      rows[0].name,
    );
    return this.get(actor, id);
  }
}
