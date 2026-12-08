import type { FastifyInstance } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ORG_KINDS } from '../domain.js';
import { actorOf } from '../plugins/auth.js';
import type { Services } from '../services/index.js';
import { email, organizationProfile, password } from './schemas.js';

export const authRoutes =
  (services: Services): FastifyPluginAsyncZod =>
  async (app) => {
    const loginLimit = { rateLimit: { max: services.config.rateLimit.login, timeWindow: '1 minute' } };

    const session = async (instance: FastifyInstance, userId: string) => {
      const state = (await services.users.sessionState(userId))!;
      const token = instance.jwt.sign({
        sub: userId,
        org: state.orgId,
        role: state.role,
        platform: state.platform,
        ver: state.version,
      });
      return {
        token,
        user: await services.users.me(userId),
        organization: await services.organizations.get(state.orgId),
        platform: state.platform,
      };
    };

    app.post(
      '/v1/auth/register',
      {
        config: { rateLimit: { max: services.config.rateLimit.register, timeWindow: '1 hour' } },
        schema: {
          tags: ['Auth'],
          summary: 'Register an issuing institution and its first administrator',
          description:
            'Creates the organisation (status `pending` until a platform administrator verifies it), its ' +
            'administrator account and its first Ed25519 signing key. Returns a session.',
          body: z.object({
            organization: organizationProfile.extend({
              kind: z.enum(ORG_KINDS),
              slug: z
                .string()
                .regex(
                  /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/,
                  'use 3-48 lowercase letters, digits and dashes',
                )
                .optional(),
            }),
            admin: z.object({ name: z.string().trim().min(2).max(120), email, password }),
          }),
        },
      },
      async (request, reply) => {
        const { userId } = await services.organizations.register(request.body);
        return reply.status(201).send(await session(app, userId));
      },
    );

    app.post(
      '/v1/auth/login',
      {
        config: loginLimit,
        schema: {
          tags: ['Auth'],
          summary: 'Sign in with e-mail and password',
          body: z.object({ email: z.string().max(254), password: z.string().max(200) }),
        },
      },
      async (request) => {
        const { userId } = await services.users.login(request.body.email, request.body.password);
        return session(app, userId);
      },
    );

    app.get(
      '/v1/auth/me',
      {
        onRequest: [app.authenticate],
        schema: { tags: ['Auth'], summary: 'Your account and organisation', security: [{ bearerAuth: [] }] },
      },
      async (request) => {
        const actor = actorOf(request);
        return {
          user: await services.users.me(actor.userId),
          organization: await services.organizations.get(actor.orgId),
          platform: actor.platform,
        };
      },
    );

    app.post(
      '/v1/auth/password',
      {
        onRequest: [app.authenticate],
        config: loginLimit,
        schema: {
          tags: ['Auth'],
          summary: 'Change your password (ends your other sessions)',
          security: [{ bearerAuth: [] }],
          body: z.object({ currentPassword: z.string().max(200), newPassword: password }),
        },
      },
      async (request) => {
        const actor = actorOf(request);
        await services.users.changePassword(actor, request.body.currentPassword, request.body.newPassword);
        return session(app, actor.userId);
      },
    );

    app.post(
      '/v1/auth/logout-everywhere',
      {
        onRequest: [app.authenticate],
        schema: { tags: ['Auth'], summary: 'End all of your sessions', security: [{ bearerAuth: [] }] },
      },
      async (request, reply) => {
        await services.users.signOutEverywhere(actorOf(request));
        return reply.status(204).send();
      },
    );
  };
