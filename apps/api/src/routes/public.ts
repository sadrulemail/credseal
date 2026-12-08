import { formatCode, normalizeCode } from '@credseal/core';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import QRCode from 'qrcode';
import { z } from 'zod';
import { ACHIEVEMENT_TYPES } from '@credseal/core';
import { notFound } from '../lib/errors.js';
import { API_VERSION } from '../lib/version.js';
import type { Services } from '../services/index.js';
import { uuid } from './schemas.js';

const slug = z.string().regex(/^[a-z0-9-]{1,64}$/);

export const publicRoutes =
  (services: Services): FastifyPluginAsyncZod =>
  async (app) => {
    const verifyLimit = { rateLimit: { max: services.config.rateLimit.verify, timeWindow: '1 minute' } };

    // Polled every few seconds by container health checks: not worth a log line each time.
    app.get('/healthz', { logLevel: 'silent', schema: { hide: true } }, async () => ({ ok: true }));

    app.get(
      '/v1/meta',
      { schema: { tags: ['Public'], summary: 'Platform information for clients' } },
      async () => ({
        name: 'CredSeal',
        version: API_VERSION,
        publicUrl: services.config.publicUrl,
        issuerApprovalRequired: services.config.issuerApprovalRequired,
        maxBatchSize: services.config.maxBatchSize,
        achievementTypes: ACHIEVEMENT_TYPES,
        standards: [
          'W3C Verifiable Credentials Data Model 2.0',
          '1EdTech Open Badges 3.0',
          'W3C Data Integrity EdDSA (eddsa-jcs-2022)',
          'W3C Bitstring Status List 1.0',
          'did:web',
        ],
      }),
    );

    app.get(
      '/v1/verify/:code',
      {
        config: verifyLimit,
        schema: {
          tags: ['Public'],
          summary: 'Verify a credential by its code (what a QR scan opens)',
          description:
            'Returns the signed credential and a full verification report: issuer signature, issuer standing, ' +
            'revocation status and validity period. Every call is counted (anonymously) for the issuer.',
          params: z.object({ code: z.string().max(40) }),
          querystring: z.object({ via: z.enum(['qr', 'link', 'code']).default('link') }),
        },
      },
      async (request) => services.verification.verifyCode(request.params.code, request.query.via),
    );

    app.post(
      '/v1/verify',
      {
        config: verifyLimit,
        bodyLimit: 1024 * 1024,
        schema: {
          tags: ['Public'],
          summary: 'Verify a credential document (JSON) from any did:web or did:key issuer',
          body: z.object({ credential: z.unknown() }),
        },
      },
      async (request) => services.verification.verifyPresented(request.body.credential, 'api'),
    );

    app.get(
      '/v1/credentials/:code/qr.svg',
      {
        config: verifyLimit,
        schema: {
          tags: ['Public'],
          summary: 'QR code (SVG) of a credential’s verification link, for printing',
          params: z.object({ code: z.string().max(40) }),
        },
      },
      async (request, reply) => {
        const code = normalizeCode(request.params.code);
        if (!code || !(await services.credentials.publicRecord(code))) throw notFound('Credential');
        const svg = await QRCode.toString(`${services.credentials.verifyUrl(code)}?via=qr`, {
          type: 'svg',
          errorCorrectionLevel: 'M',
          margin: 1,
        });
        return reply
          .type('image/svg+xml')
          .header('cache-control', 'public, max-age=86400')
          .header('content-disposition', `inline; filename="${formatCode(code)}.svg"`)
          .send(svg);
      },
    );

    app.get(
      '/issuers/:slug/did.json',
      {
        schema: {
          tags: ['Public'],
          summary: "An issuer's did:web DID document (its public signing keys)",
          params: z.object({ slug }),
        },
      },
      async (request, reply) => {
        const org = await services.organizations.bySlug(request.params.slug);
        return reply
          .type('application/did+json')
          .header('cache-control', 'public, max-age=300')
          .send(await services.keys.didDocument(org));
      },
    );

    app.get(
      '/v1/status-lists/:slug/:seq',
      {
        schema: {
          tags: ['Public'],
          summary: "An issuer's signed Bitstring Status List credential (revocations)",
          params: z.object({ slug, seq: z.coerce.number().int().min(1) }),
        },
      },
      async (request, reply) =>
        reply
          .header('cache-control', 'public, max-age=60')
          .send(await services.statusLists.publicList(request.params.slug, request.params.seq)),
    );

    app.get(
      '/v1/achievements/:id',
      {
        schema: {
          tags: ['Public'],
          summary: 'An achievement definition (Open Badges 3.0 Achievement)',
          params: z.object({ id: uuid }),
        },
      },
      async (request) => services.templates.publicAchievement(request.params.id),
    );

    app.get(
      '/v1/issuers',
      { schema: { tags: ['Public'], summary: 'Directory of verified issuers' } },
      async () =>
        (await services.organizations.directory()).map((org) => ({
          slug: org.slug,
          did: org.did,
          name: org.name,
          kind: org.kind,
          country: org.country,
          website: org.website,
          accreditation: org.accreditation,
          logoUrl: org.logoUrl,
          credentialsIssued: org.credentialsIssued,
          verifiedSince: org.reviewedAt,
        })),
    );

    app.get(
      '/v1/issuers/:slug/logo',
      { schema: { tags: ['Public'], summary: "An issuer's logo", params: z.object({ slug }) } },
      async (request, reply) => {
        const logo = await services.organizations.logo(request.params.slug);
        return reply.type(logo.type).header('cache-control', 'public, max-age=3600').send(logo.data);
      },
    );

    app.get(
      '/v1/trust',
      {
        schema: {
          tags: ['Public'],
          summary: 'What this platform knows about an issuer DID',
          querystring: z.object({ did: z.string().max(300) }),
        },
      },
      async (request) => {
        const trust = await services.organizations.trustByDid(request.query.did);
        if (!trust) throw notFound('Issuer');
        return trust;
      },
    );

    app.get(
      '/v1/ledger',
      {
        schema: {
          tags: ['Public'],
          summary: 'Transparency ledger entries, newest first',
          querystring: z.object({
            before: z.coerce.number().int().min(1).optional(),
            limit: z.coerce.number().int().min(1).max(200).default(50),
          }),
        },
      },
      async (request) => services.ledger.list(request.query),
    );

    app.get(
      '/v1/ledger/verify',
      {
        config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
        schema: { tags: ['Public'], summary: 'Re-compute the whole ledger hash chain' },
      },
      async () => services.ledger.verify(),
    );
  };
