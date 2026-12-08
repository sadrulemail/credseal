import { randomUUID } from 'node:crypto';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createDatabase } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';
import { hashPassword } from '../src/lib/crypto.js';

export const PASSWORD = 'Correct-Horse-42';
export const PUBLIC_URL = 'https://certs.example.org';

export async function setup(env: Record<string, string> = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-that-is-long-enough-for-hs256-signing',
    KEY_ENCRYPTION_KEY: 'ab'.repeat(32),
    PUBLIC_URL,
    CORS_ORIGINS: PUBLIC_URL,
    RATE_LIMIT_VERIFY: '10000',
    RATE_LIMIT_LOGIN: '10000',
    RATE_LIMIT_REGISTER: '10000',
    ...env,
  });
  const db = await createDatabase({ url: undefined, pgliteDataDir: 'memory://' });
  await migrate(db);
  const { app, services } = await buildApp({ config, db });
  await app.ready();

  const call = async (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    options: { token?: string; body?: unknown } = {},
  ) => {
    const response = await app.inject({
      method,
      url,
      headers: options.token ? { authorization: `Bearer ${options.token}` } : {},
      ...(options.body !== undefined ? { payload: options.body as object } : {}),
    });
    let json: any;
    try {
      json = response.json();
    } catch {
      json = null;
    }
    return { status: response.statusCode, json, body: response.body, headers: response.headers };
  };

  const login = async (email: string, password = PASSWORD) => {
    const response = await call('POST', '/v1/auth/login', { body: { email, password } });
    if (response.status !== 200) throw new Error(`login failed: ${response.body}`);
    return response.json.token as string;
  };

  /** The platform operator: inserted directly, as the seed does (it cannot register itself). */
  const platformToken = async () => {
    const orgId = randomUUID();
    await db.query(
      `INSERT INTO organizations (id, slug, name, kind, status) VALUES ($1, 'trust-office', 'Trust Office', 'platform', 'verified')`,
      [orgId],
    );
    await db.query(
      `INSERT INTO users (id, org_id, email, name, password_hash, role) VALUES ($1, $2, 'ops@platform.test', 'Ops', $3, 'admin')`,
      [randomUUID(), orgId, await hashPassword(PASSWORD)],
    );
    return login('ops@platform.test');
  };

  const close = async () => {
    await app.close();
    await db.close();
  };

  return { app, services, db, config, call, login, platformToken, close };
}

export type TestContext = Awaited<ReturnType<typeof setup>>;

export const DESIGN = {
  layout: 'classic',
  accent: '#1e3a8a',
  signatories: [{ name: 'Prof. Jane Roe', title: 'Vice-Chancellor' }],
} as const;
