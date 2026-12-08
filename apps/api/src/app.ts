import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyError, type FastifyServerOptions } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Config } from './config.js';
import type { Database } from './db/client.js';
import { AppError } from './lib/errors.js';
import { API_VERSION } from './lib/version.js';
import { authPlugin } from './plugins/auth.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { credentialRoutes } from './routes/credentials.js';
import { organizationRoutes } from './routes/organization.js';
import { publicRoutes } from './routes/public.js';
import { templateRoutes } from './routes/templates.js';
import { createServices } from './services/index.js';

export interface BuildAppOptions {
  config: Config;
  db: Database;
  logger?: FastifyServerOptions['logger'];
}

/** Paths any website may read: verifiers elsewhere fetch DID documents and status lists from the browser. */
const OPEN_CORS =
  /^\/(issuers\/[^/]+\/did\.json|v1\/(status-lists|verify|achievements|issuers|trust|ledger|meta)\b)/;

export async function buildApp({ config, db, logger = false }: BuildAppOptions) {
  const app = Fastify({
    logger,
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const services = createServices({ config, db, log: app.log });

  // The API serves JSON only; the CSP is relaxed so the Swagger UI at /docs can render.
  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
  await app.register(cors, {
    delegator: (request, callback) => {
      const open = OPEN_CORS.test(request.url ?? '');
      callback(null, {
        origin: open ? '*' : config.corsOrigins,
        methods: open ? ['GET', 'POST', 'OPTIONS'] : ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      });
    },
  });
  await app.register(rateLimit, { global: false });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'CredSeal API',
        version: API_VERSION,
        description:
          'Tamper-evident digital certificates. Institutions issue W3C Verifiable Credentials 2.0 / Open Badges ' +
          '3.0, signed with Ed25519 (eddsa-jcs-2022) under their did:web identity; anyone verifies them by QR ' +
          'code, link, code or file. Revocation uses W3C Bitstring Status Lists, and every issuance, revocation ' +
          'and key change is recorded in a public, hash-chained transparency ledger.',
      },
      servers: [{ url: config.publicUrl }],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT or API key',
            description:
              'A session token from POST /v1/auth/login, or an organisation API key (csk_…) for the endpoints ' +
              'that accept one: each lists the scope it needs.',
          },
        },
      },
      tags: [
        {
          name: 'Public',
          description: 'No authentication: verification, DID documents, status lists, ledger',
        },
        { name: 'Auth', description: 'Registration, sign-in and your account' },
        { name: 'Credentials', description: 'Issue, search, export and revoke credentials' },
        { name: 'Templates', description: 'What an achievement is and how its certificate looks' },
        { name: 'Organization', description: 'Your institution’s public profile and activity log' },
        { name: 'Signing keys', description: 'Ed25519 keys published in your DID document' },
        { name: 'Team', description: 'People in your organisation and their roles' },
        { name: 'API keys', description: 'Keys for your student information system or LMS' },
        { name: 'Platform', description: 'Issuer verification, for the platform operator' },
      ],
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });
  await app.register(authPlugin, {
    secret: config.auth.jwtSecret,
    ttl: config.auth.jwtTtl,
    sessions: services.users,
    apiKeys: services.apiKeys,
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      });
    }
    if (hasZodFastifySchemaValidationErrors(error)) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Some fields are missing or invalid.',
          details: error.validation.map((issue) => ({
            field: issue.instancePath.replace(/^\//, '').replaceAll('/', '.') || error.validationContext,
            message: issue.message,
          })),
        },
      });
    }
    if (error.statusCode === 429) {
      return reply
        .status(429)
        .send({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again shortly.' } });
    }
    if (error.statusCode && error.statusCode < 500) {
      return reply
        .status(error.statusCode)
        .send({ error: { code: error.code ?? 'BAD_REQUEST', message: error.message } });
    }
    request.log.error({ err: error }, 'Unhandled error');
    return reply
      .status(500)
      .send({ error: { code: 'INTERNAL', message: 'Something went wrong on our side.' } });
  });
  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .send({ error: { code: 'NOT_FOUND', message: `No route for ${request.method} ${request.url}` } }),
  );

  // Every route that accepts API keys documents the scope it needs.
  app.addHook('onRoute', (route) => {
    const scope = route.config?.apiKeyScope;
    if (!scope || !route.schema) return;
    const note = `API keys need the \`${scope}\` scope.`;
    const schema = route.schema as { description?: string };
    schema.description = schema.description ? `${schema.description}\n\n${note}` : note;
  });

  await app.register(publicRoutes(services));
  await app.register(authRoutes(services));
  await app.register(organizationRoutes(services));
  await app.register(templateRoutes(services));
  await app.register(credentialRoutes(services));
  await app.register(adminRoutes(services));

  return { app, services };
}
