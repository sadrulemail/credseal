import fjwt from '@fastify/jwt';
import type { FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { Actor, ApiKeyScope, UserRole } from '../domain.js';
import { AppError, unauthorized } from '../lib/errors.js';
import { ApiKeyService, type ApiKeyPrincipal } from '../services/api-keys.js';
import type { SessionState } from '../services/users.js';

export interface TokenClaims {
  sub: string;
  org: string;
  role: UserRole;
  platform: boolean;
  /** The user's session version when the token was issued; a newer version ends the session. */
  ver: number;
  apiKey?: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: TokenClaims;
    user: TokenClaims;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    /** onRequest hook: rejects requests without a valid bearer token or API key. */
    authenticate: (request: FastifyRequest) => Promise<void>;
  }
  interface FastifyContextConfig {
    /**
     * The scope an API key needs to call this route. Routes without one are closed to API keys:
     * account, team and key settings are for people only.
     */
    apiKeyScope?: ApiKeyScope;
  }
}

export interface AuthPluginOptions {
  secret: string;
  ttl: string;
  sessions: { sessionState(userId: string): Promise<SessionState | null> };
  apiKeys: { authenticate(key: string): Promise<ApiKeyPrincipal | null> };
}

function bearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token.trim() : null;
}

/**
 * Bearer authentication with short JWTs or organisation API keys (`csk_…`). Every request also
 * re-reads the account, so deactivating someone, changing their password or "sign out
 * everywhere" takes effect at once, and a role change applies to the very next request.
 */
export const authPlugin = fp<AuthPluginOptions>(async (app, options) => {
  await app.register(fjwt, { secret: options.secret, sign: { expiresIn: options.ttl } });
  app.decorate('authenticate', async (request: FastifyRequest) => {
    const token = bearerToken(request);
    if (token && ApiKeyService.isApiKey(token)) {
      const key = await options.apiKeys.authenticate(token);
      if (!key) throw unauthorized('This API key is not valid or was revoked.');
      const scope = request.routeOptions.config.apiKeyScope;
      if (!scope) {
        throw new AppError(403, 'API_KEY_NOT_ALLOWED', 'API keys cannot use this endpoint. Sign in instead.');
      }
      if (!key.scopes.includes(scope)) {
        throw new AppError(403, 'INSUFFICIENT_SCOPE', `This API key does not have the "${scope}" scope.`);
      }
      request.user = {
        sub: key.userId,
        org: key.orgId,
        role: key.role,
        platform: false,
        ver: 0,
        apiKey: key.keyId,
      };
      return;
    }
    try {
      await request.jwtVerify();
    } catch {
      throw unauthorized('Your session is missing or has expired. Sign in again.');
    }
    const claims = request.user;
    const state = await options.sessions.sessionState(claims.sub);
    if (!state || !state.active || state.version !== claims.ver || state.orgId !== claims.org) {
      throw unauthorized('Your session has ended. Sign in again.');
    }
    request.user = { ...claims, role: state.role, platform: state.platform };
  });
});

export function actorOf(request: FastifyRequest): Actor {
  const { sub, org, role, platform, apiKey } = request.user;
  return { userId: sub, orgId: org, role, platform, ...(apiKey ? { apiKeyId: apiKey } : {}) };
}
