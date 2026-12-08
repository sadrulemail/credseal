import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { REVOCATION_REASONS, type RevocationReason } from '../domain.js';
import { actorOf } from '../plugins/auth.js';
import type { Services } from '../services/index.js';
import { pagination, recipient, uuid } from './schemas.js';

const filters = {
  q: z.string().max(200).optional(),
  status: z.enum(['active', 'revoked', 'expired']).optional(),
  templateId: uuid.optional(),
  batchId: uuid.optional(),
};

export const credentialRoutes =
  (services: Services): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];

    app.get(
      '/v1/dashboard',
      {
        schema: {
          tags: ['Credentials'],
          summary: 'Issuance and verification activity, last 30 days',
          security,
        },
      },
      async (request) => services.stats.dashboard(actorOf(request)),
    );

    app.get(
      '/v1/credentials',
      {
        config: { apiKeyScope: 'credentials:read' },
        schema: {
          tags: ['Credentials'],
          summary: 'Search issued credentials',
          description: '`q` matches name, e-mail, learner ID or verification code.',
          security,
          querystring: z.object({ ...filters, ...pagination }),
        },
      },
      async (request) => services.credentials.list(actorOf(request), request.query),
    );

    app.get(
      '/v1/credentials/export.csv',
      {
        config: { apiKeyScope: 'credentials:read' },
        schema: {
          tags: ['Credentials'],
          summary: 'Export credentials as CSV, with verification links (for mail merge)',
          security,
          querystring: z.object(filters),
        },
      },
      async (request, reply) => {
        const csv = await services.credentials.exportCsv(actorOf(request), request.query);
        return reply
          .type('text/csv; charset=utf-8')
          .header(
            'content-disposition',
            `attachment; filename="credentials-${new Date().toISOString().slice(0, 10)}.csv"`,
          )
          .send(`\uFEFF${csv}`);
      },
    );

    app.post(
      '/v1/credentials',
      {
        config: { apiKeyScope: 'credentials:issue' },
        schema: {
          tags: ['Credentials'],
          summary: 'Issue a credential',
          description:
            'Builds a W3C VC 2.0 / Open Badges 3.0 credential from the template, signs it (eddsa-jcs-2022) ' +
            'and records it in the transparency ledger.',
          security,
          body: z.object({ templateId: uuid, recipient }),
        },
      },
      async (request, reply) => {
        const { credentials } = await services.credentials.issue(actorOf(request), {
          templateId: request.body.templateId,
          recipients: [request.body.recipient],
          source: 'single',
        });
        return reply.status(201).send(credentials[0]);
      },
    );

    app.post(
      '/v1/credentials/batch',
      {
        bodyLimit: 8 * 1024 * 1024,
        config: { apiKeyScope: 'credentials:issue' },
        schema: {
          tags: ['Credentials'],
          summary: 'Issue many credentials at once (all or nothing)',
          security,
          body: z.object({
            templateId: uuid,
            name: z.string().trim().max(160).optional(),
            source: z.enum(['csv', 'api']).default('api'),
            recipients: z.array(recipient).min(1),
          }),
        },
      },
      async (request, reply) => {
        const result = await services.credentials.issue(actorOf(request), {
          templateId: request.body.templateId,
          recipients: request.body.recipients,
          batchName: request.body.name ?? null,
          source: request.body.source,
        });
        return reply.status(201).send(result);
      },
    );

    app.get(
      '/v1/batches',
      { schema: { tags: ['Credentials'], summary: 'Issuance batches', security } },
      async (request) => services.credentials.batches(actorOf(request)),
    );

    app.get(
      '/v1/credentials/:id',
      {
        config: { apiKeyScope: 'credentials:read' },
        schema: {
          tags: ['Credentials'],
          summary: 'A credential with its signed document, ledger entries and verification history',
          security,
          params: z.object({ id: uuid }),
        },
      },
      async (request) => services.credentials.get(actorOf(request), request.params.id),
    );

    app.post(
      '/v1/credentials/:id/revoke',
      {
        config: { apiKeyScope: 'credentials:revoke' },
        schema: {
          tags: ['Credentials'],
          summary: 'Revoke a credential (permanent)',
          description: 'Sets its bit in the signed Bitstring Status List; every verifier sees it at once.',
          security,
          params: z.object({ id: uuid }),
          body: z.object({
            reason: z.enum(Object.keys(REVOCATION_REASONS) as [RevocationReason, ...RevocationReason[]]),
            note: z.string().trim().max(500).optional(),
          }),
        },
      },
      async (request) =>
        services.credentials.revoke(
          actorOf(request),
          request.params.id,
          request.body.reason,
          request.body.note || null,
        ),
    );
  };
