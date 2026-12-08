import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { actorOf } from '../plugins/auth.js';
import type { Services } from '../services/index.js';
import { templateBody, uuid } from './schemas.js';

export const templateRoutes =
  (services: Services): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];

    app.get(
      '/v1/templates',
      {
        config: { apiKeyScope: 'templates:read' },
        schema: {
          tags: ['Templates'],
          summary: 'Credential templates',
          security,
          querystring: z.object({ archived: z.enum(['true', 'false']).default('false') }),
        },
      },
      async (request) => services.templates.list(actorOf(request), request.query.archived === 'true'),
    );

    app.get(
      '/v1/templates/:id',
      {
        config: { apiKeyScope: 'templates:read' },
        schema: { tags: ['Templates'], summary: 'A template', security, params: z.object({ id: uuid }) },
      },
      async (request) => services.templates.get(actorOf(request), request.params.id),
    );

    app.post(
      '/v1/templates',
      { schema: { tags: ['Templates'], summary: 'Create a template', security, body: templateBody } },
      async (request, reply) =>
        reply.status(201).send(await services.templates.create(actorOf(request), request.body)),
    );

    app.put(
      '/v1/templates/:id',
      {
        schema: {
          tags: ['Templates'],
          summary: 'Update a template (affects credentials issued from now on)',
          security,
          params: z.object({ id: uuid }),
          body: templateBody,
        },
      },
      async (request) => services.templates.update(actorOf(request), request.params.id, request.body),
    );

    app.post(
      '/v1/templates/:id/archive',
      {
        schema: {
          tags: ['Templates'],
          summary: 'Archive or restore a template',
          security,
          params: z.object({ id: uuid }),
          body: z.object({ archived: z.boolean() }),
        },
      },
      async (request) =>
        services.templates.setArchived(actorOf(request), request.params.id, request.body.archived),
    );
  };
