import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD, seedDemoData } from '../src/seed/demo.js';
import { setup, type TestContext } from './helpers.js';

let t: TestContext;

beforeAll(async () => {
  t = await setup();
  await seedDemoData(t.services, { info: () => undefined, warn: () => undefined, error: () => undefined });
});

afterAll(() => t.close());

describe('demo data', () => {
  it('signs in every demo account', async () => {
    for (const email of [
      'admin@credseal.example',
      'registrar@northbridge.example',
      'admin@meridian.example',
    ]) {
      expect(await t.login(email, DEMO_PASSWORD)).toBeTruthy();
    }
  });

  it('covers every verdict a verifier can see', async () => {
    const { rows } = await t.db.query<{ code: string; slug: string; status: string; expired: boolean }>(
      `SELECT c.code, o.slug, c.status, (c.valid_until < now()) AS expired
         FROM credentials c JOIN organizations o ON o.id = c.org_id`,
    );
    const verdict = async (row: (typeof rows)[number] | undefined) =>
      (await t.call('GET', `/v1/verify/${row!.code}`)).json.report.verdict;
    expect(await verdict(rows.find((row) => row.slug === 'northbridge' && row.status === 'active'))).toBe(
      'verified',
    );
    expect(await verdict(rows.find((row) => row.status === 'revoked'))).toBe('revoked');
    expect(await verdict(rows.find((row) => row.expired))).toBe('expired');
    expect(await verdict(rows.find((row) => row.slug === 'swiftcert'))).toBe('untrusted');
  });

  it('has dashboard history and an intact ledger', async () => {
    const token = await t.login('registrar@northbridge.example', DEMO_PASSWORD);
    const dashboard = await t.call('GET', '/v1/dashboard', { token });
    expect(dashboard.json.totals.issued).toBe(32);
    expect(dashboard.json.totals.verifications).toBeGreaterThan(10);
    expect((await t.call('GET', '/v1/ledger/verify')).json.ok).toBe(true);
  });
});
