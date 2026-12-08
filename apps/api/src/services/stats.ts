import type { Actor } from '../domain.js';
import type { CredentialService } from './credentials.js';
import { requirePlatform, type Context } from './util.js';

const DAYS = 30;

export class StatsService {
  constructor(
    private readonly ctx: Context,
    private readonly credentials: CredentialService,
  ) {}

  async dashboard(actor: Actor) {
    const db = this.ctx.db;
    const [totals, daily, verdicts, methods, templates, recent] = await Promise.all([
      db.query<Record<string, number>>(
        `SELECT count(*)::int AS issued,
                count(*) FILTER (WHERE status = 'active' AND (valid_until IS NULL OR valid_until >= now()))::int AS active,
                count(*) FILTER (WHERE status = 'revoked')::int AS revoked,
                count(*) FILTER (WHERE status = 'active' AND valid_until < now())::int AS expired,
                (SELECT count(*)::int FROM verification_events WHERE org_id = $1) AS verifications,
                (SELECT count(*)::int FROM verification_events
                  WHERE org_id = $1 AND created_at >= now() - interval '30 days') AS verifications30d,
                (SELECT count(*)::int FROM templates WHERE org_id = $1 AND NOT archived) AS templates
           FROM credentials WHERE org_id = $1`,
        [actor.orgId],
      ),
      db.query<{ day: string; issued: number; verifications: number }>(
        `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
                (SELECT count(*)::int FROM credentials c
                  WHERE c.org_id = $1 AND c.created_at >= d.day AND c.created_at < d.day + interval '1 day') AS issued,
                (SELECT count(*)::int FROM verification_events v
                  WHERE v.org_id = $1 AND v.created_at >= d.day AND v.created_at < d.day + interval '1 day') AS verifications
           FROM generate_series(date_trunc('day', now()) - interval '${DAYS - 1} days', date_trunc('day', now()),
                                interval '1 day') AS d(day)
          ORDER BY d.day`,
        [actor.orgId],
      ),
      db.query<{ verdict: string; n: number }>(
        `SELECT verdict, count(*)::int AS n FROM verification_events
          WHERE org_id = $1 AND created_at >= now() - interval '${DAYS} days' GROUP BY verdict`,
        [actor.orgId],
      ),
      db.query<{ method: string; n: number }>(
        `SELECT method, count(*)::int AS n FROM verification_events
          WHERE org_id = $1 AND created_at >= now() - interval '${DAYS} days' GROUP BY method`,
        [actor.orgId],
      ),
      db.query<{ id: string; name: string; issued: number; verifications: number }>(
        `SELECT t.id, t.name, count(DISTINCT c.id)::int AS issued, count(v.id)::int AS verifications
           FROM templates t LEFT JOIN credentials c ON c.template_id = t.id
           LEFT JOIN verification_events v ON v.credential_id = c.id
          WHERE t.org_id = $1 GROUP BY t.id, t.name ORDER BY issued DESC, t.name LIMIT 5`,
        [actor.orgId],
      ),
      this.credentials.list(actor, { page: 1, pageSize: 6 }),
    ]);
    return {
      totals: totals.rows[0]!,
      daily: daily.rows,
      verdicts: Object.fromEntries(verdicts.rows.map((row) => [row.verdict, row.n])),
      methods: Object.fromEntries(methods.rows.map((row) => [row.method, row.n])),
      topTemplates: templates.rows,
      recent: recent.items,
    };
  }

  async platform(actor: Actor) {
    requirePlatform(actor);
    const { rows } = await this.ctx.db.query<Record<string, number>>(
      `SELECT (SELECT count(*)::int FROM organizations WHERE kind <> 'platform' AND status = 'verified') AS verified,
              (SELECT count(*)::int FROM organizations WHERE kind <> 'platform' AND status = 'pending') AS pending,
              (SELECT count(*)::int FROM organizations WHERE kind <> 'platform' AND status = 'suspended') AS suspended,
              (SELECT count(*)::int FROM credentials) AS credentials,
              (SELECT count(*)::int FROM verification_events) AS verifications,
              (SELECT count(*)::int FROM ledger) AS ledger`,
    );
    return rows[0]!;
  }
}
