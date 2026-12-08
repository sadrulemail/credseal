import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { API_KEY_SCOPES, USER_ROLES } from '../domain.js';
import { actorOf } from '../plugins/auth.js';
import type { Services } from '../services/index.js';
import { email, organizationProfile, uuid } from './schemas.js';

export const organizationRoutes =
  (services: Services): FastifyPluginAsyncZod =>
  async (app) => {
    app.addHook('onRequest', app.authenticate);
    const security = [{ bearerAuth: [] }];

    app.get(
      '/v1/organization',
      { schema: { tags: ['Organization'], summary: 'Your organisation', security } },
      async (request) => services.organizations.get(actorOf(request).orgId),
    );

    app.patch(
      '/v1/organization',
      {
        schema: {
          tags: ['Organization'],
          summary: 'Update the public profile (administrators)',
          description:
            'Changes apply to credentials issued from now on; issued credentials keep what they were signed with.',
          security,
          body: organizationProfile.partial(),
        },
      },
      async (request) => services.organizations.update(actorOf(request), request.body),
    );

    app.put(
      '/v1/organization/logo',
      {
        bodyLimit: 512 * 1024,
        schema: {
          tags: ['Organization'],
          summary: 'Set or remove the logo (PNG, JPEG or WebP data URL, up to 300 KB)',
          security,
          body: z.object({ dataUrl: z.string().max(450_000).nullable() }),
        },
      },
      async (request) => services.organizations.setLogo(actorOf(request), request.body.dataUrl),
    );

    app.get(
      '/v1/organization/keys',
      { schema: { tags: ['Signing keys'], summary: 'Signing keys, newest first', security } },
      async (request) => services.keys.list(await services.organizations.get(actorOf(request).orgId)),
    );

    app.post(
      '/v1/organization/keys/rotate',
      {
        schema: {
          tags: ['Signing keys'],
          summary: 'Rotate the signing key',
          description:
            'The current key is retired: what it signed stays valid. New credentials use a new key.',
          security,
        },
      },
      async (request) => {
        const actor = actorOf(request);
        return services.keys.rotate(actor, await services.organizations.get(actor.orgId));
      },
    );

    app.post(
      '/v1/organization/keys/:id/revoke',
      {
        schema: {
          tags: ['Signing keys'],
          summary: 'Revoke a compromised key',
          description:
            'The key may no longer sign anything and everything it signed fails verification. With `resign`, ' +
            'every credential it signed is re-signed with a new key (same content and code).',
          security,
          params: z.object({ id: uuid }),
          body: z.object({ resign: z.boolean().default(true) }),
        },
      },
      async (request) => {
        const actor = actorOf(request);
        const org = await services.organizations.get(actor.orgId);
        return services.keys.revoke(actor, org, request.params.id, {
          resign: request.body.resign,
          resignStatusLists: (tx) => services.statusLists.signAll(tx, org),
        });
      },
    );

    app.get(
      '/v1/team',
      { schema: { tags: ['Team'], summary: 'Members of your organisation', security } },
      async (request) => services.users.team(actorOf(request)),
    );

    app.post(
      '/v1/team',
      {
        schema: {
          tags: ['Team'],
          summary: 'Add a member (administrators). Returns a temporary password, shown once.',
          security,
          body: z.object({ name: z.string().trim().min(2).max(120), email, role: z.enum(USER_ROLES) }),
        },
      },
      async (request, reply) =>
        reply.status(201).send(await services.users.invite(actorOf(request), request.body)),
    );

    app.patch(
      '/v1/team/:id',
      {
        schema: {
          tags: ['Team'],
          summary: "Change a member's role or deactivate them (administrators)",
          security,
          params: z.object({ id: uuid }),
          body: z.object({ role: z.enum(USER_ROLES).optional(), active: z.boolean().optional() }),
        },
      },
      async (request) => services.users.updateMember(actorOf(request), request.params.id, request.body),
    );

    app.get(
      '/v1/api-keys',
      { schema: { tags: ['API keys'], summary: 'API keys (administrators)', security } },
      async (request) => services.apiKeys.list(actorOf(request)),
    );

    app.post(
      '/v1/api-keys',
      {
        schema: {
          tags: ['API keys'],
          summary: 'Create an API key for a student information system or LMS. The key is shown once.',
          security,
          body: z.object({
            name: z.string().trim().min(2).max(80),
            scopes: z.array(z.enum(API_KEY_SCOPES)).min(1),
          }),
        },
      },
      async (request, reply) =>
        reply
          .status(201)
          .send(
            await services.apiKeys.create(actorOf(request), request.body.name, [
              ...new Set(request.body.scopes),
            ]),
          ),
    );

    app.delete(
      '/v1/api-keys/:id',
      {
        schema: {
          tags: ['API keys'],
          summary: 'Revoke an API key',
          security,
          params: z.object({ id: uuid }),
        },
      },
      async (request, reply) => {
        await services.apiKeys.revoke(actorOf(request), request.params.id);
        return reply.status(204).send();
      },
    );

    app.get(
      '/v1/activity',
      {
        schema: {
          tags: ['Organization'],
          summary: "Your organisation's activity log",
          security,
          querystring: z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }),
        },
      },
      async (request) => services.audit.list(actorOf(request).orgId, request.query.limit),
    );
  };
