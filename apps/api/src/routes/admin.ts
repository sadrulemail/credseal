import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf } from '../plugins/auth.js';
import type { Services } from '../services/index.js';
import { uuid } from './schemas.js';

export const adminRoutes =
  (services: Services): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];

    app.get(
      '/v1/admin/overview',
      { schema: { tags: ['Platform'], summary: 'Platform totals (platform administrators)', security } },
      async (request) => services.stats.platform(actorOf(request)),
    );

    app.get(
      '/v1/admin/organizations',
      {
        schema: {
          tags: ['Platform'],
          summary: 'Issuers to review (platform administrators)',
          security,
          querystring: z.object({ status: z.enum(['pending', 'verified', 'suspended']).optional() }),
        },
      },
      async (request) => services.organizations.listForReview(actorOf(request), request.query.status),
    );

    app.post(
      '/v1/admin/organizations/:id/review',
      {
        schema: {
          tags: ['Platform'],
          summary: 'Verify or suspend an issuer',
          description:
            'Verified issuers show as trusted on every verification. Suspended issuers cannot issue, and ' +
            'their credentials verify as untrusted. Each decision is recorded in the transparency ledger.',
          security,
          params: z.object({ id: uuid }),
          body: z.object({
            status: z.enum(['verified', 'suspended', 'pending']),
            note: z.string().trim().max(500).optional(),
          }),
        },
      },
      async (request) =>
        services.organizations.review(
          actorOf(request),
          request.params.id,
          request.body.status,
          request.body.note || null,
        ),
    );
  };
