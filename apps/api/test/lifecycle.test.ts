import {
  credentialFingerprint,
  decodeStatusList,
  getStatusBit,
  normalizeCode,
  verifyCredential,
  type JsonObject,
} from '@credseal/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DESIGN, PASSWORD, PUBLIC_URL, setup, type TestContext } from './helpers.js';

let t: TestContext;
let platform: string;
let admin: string;
let orgId: string;
let templateId: string;

beforeAll(async () => {
  t = await setup();
  platform = await t.platformToken();
  const registered = await t.call('POST', '/v1/auth/register', {
    body: {
      organization: {
        name: 'Northbridge University',
        kind: 'university',
        slug: 'northbridge',
        country: 'Bangladesh',
      },
      admin: { name: 'Registrar', email: 'registrar@nbu.test', password: PASSWORD },
    },
  });
  expect(registered.status).toBe(201);
  admin = registered.json.token;
  orgId = registered.json.organization.id;
  expect(registered.json.organization).toMatchObject({
    status: 'pending',
    did: 'did:web:certs.example.org:issuers:northbridge',
  });
});

afterAll(() => t.close());

describe('issuer onboarding', () => {
  it('refuses duplicate short names and e-mail addresses', async () => {
    const again = await t.call('POST', '/v1/auth/register', {
      body: {
        organization: { name: 'Other', kind: 'college', slug: 'northbridge' },
        admin: { name: 'Xavier', email: 'someone@else.test', password: PASSWORD },
      },
    });
    expect(again.status).toBe(409);
  });

  it('publishes the issuer DID document with its first key', async () => {
    const did = await t.call('GET', '/issuers/northbridge/did.json');
    expect(did.status).toBe(200);
    expect(did.headers['content-type']).toContain('application/did+json');
    expect(did.headers['access-control-allow-origin']).toBe('*');
    expect(did.json.id).toBe('did:web:certs.example.org:issuers:northbridge');
    expect(did.json.assertionMethod).toEqual(['did:web:certs.example.org:issuers:northbridge#key-1']);
    expect(did.json.verificationMethod[0].publicKeyMultibase).toMatch(/^z6Mk/);
  });

  it('lets a pending issuer prepare templates but not issue', async () => {
    const template = await t.call('POST', '/v1/templates', {
      token: admin,
      body: {
        name: 'BSc in Computer Science',
        achievementType: 'BachelorDegree',
        description: 'Four-year undergraduate degree.',
        fieldOfStudy: 'Computer Science',
        credits: 160,
        design: DESIGN,
      },
    });
    expect(template.status).toBe(201);
    templateId = template.json.id;
    const blocked = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: { templateId, recipient: { name: 'Ayesha Rahman' } },
    });
    expect(blocked.status).toBe(403);
    expect(blocked.json.error.code).toBe('ISSUER_NOT_VERIFIED');
  });

  it('only platform administrators review issuers', async () => {
    const denied = await t.call('POST', `/v1/admin/organizations/${orgId}/review`, {
      token: admin,
      body: { status: 'verified' },
    });
    expect(denied.status).toBe(403);
    const queue = await t.call('GET', '/v1/admin/organizations?status=pending', { token: platform });
    expect(queue.json.map((org: any) => org.slug)).toContain('northbridge');
    const approved = await t.call('POST', `/v1/admin/organizations/${orgId}/review`, {
      token: platform,
      body: { status: 'verified', note: 'Charter checked' },
    });
    expect(approved.json.status).toBe('verified');
  });
});

describe('issuance and verification', () => {
  let credential: any;

  it('issues a signed Open Badges 3.0 credential', async () => {
    const issued = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: {
        templateId,
        recipient: {
          name: 'Ayesha Rahman',
          email: 'Ayesha@Example.com',
          learnerId: 'NBU-2022-0042',
          grade: 'CGPA 3.91 / 4.00',
          completedOn: '2026-06-30',
        },
      },
    });
    expect(issued.status).toBe(201);
    credential = issued.json;
    expect(normalizeCode(credential.code)).toBe(credential.code);
    expect(credential.verifyUrl).toBe(`${PUBLIC_URL}/v/${credential.code}`);
    expect(credential.status).toBe('active');
  });

  it('verifies by code with every check passing', async () => {
    const result = await t.call('GET', `/v1/verify/${credential.formattedCode.toLowerCase()}?via=qr`);
    expect(result.status).toBe(200);
    expect(result.json.report.verdict).toBe('verified');
    expect(result.json.report.checks.map((check: any) => [check.id, check.status])).toEqual([
      ['structure', 'pass'],
      ['signature', 'pass'],
      ['issuer', 'pass'],
      ['status', 'pass'],
      ['validity', 'pass'],
    ]);
    const vc = result.json.credential;
    expect(vc.type).toEqual(['VerifiableCredential', 'OpenBadgeCredential']);
    expect(vc.proof).toMatchObject({ type: 'DataIntegrityProof', cryptosuite: 'eddsa-jcs-2022' });
    expect(vc.credentialSubject.name).toBe('Ayesha Rahman');
    expect(JSON.stringify(vc)).not.toContain('Ayesha@Example.com');
    expect(result.json.report.fingerprint).toBe(credentialFingerprint(vc));
    expect(result.json.ledger.map((entry: any) => entry.type)).toEqual(['credential.issued']);
  });

  it('verifies independently with only public endpoints, like a browser would', async () => {
    const { json } = await t.call('GET', `/v1/verify/${credential.code}`);
    const fetchJson = async (url: string) => {
      const path = url.replace(PUBLIC_URL, '');
      const response = await t.call('GET', path);
      return response.status === 200 ? response.json : null;
    };
    const report = await verifyCredential(json.credential, {
      resolveDid: (did) => fetchJson(`${PUBLIC_URL}/${did.split(':').slice(3).join('/')}/did.json`),
      fetchStatusList: fetchJson,
    });
    expect(report.verdict).toBe('verified');
  });

  it('detects tampering with a downloaded credential', async () => {
    const { json } = await t.call('GET', `/v1/verify/${credential.code}`);
    const forged = structuredClone(json.credential);
    forged.credentialSubject.result[0].value = 'CGPA 4.00 / 4.00';
    const result = await t.call('POST', '/v1/verify', { body: { credential: forged } });
    expect(result.json.verdict).toBe('invalid');
    expect(result.json.checks.find((check: any) => check.id === 'signature').detail).toMatch(/altered/);

    const original = await t.call('POST', '/v1/verify', { body: { credential: json.credential } });
    expect(original.json.verdict).toBe('verified');
  });

  it('rejects a credential re-signed by someone else in the issuer’s name', async () => {
    const { json } = await t.call('GET', `/v1/verify/${credential.code}`);
    const forged = structuredClone(json.credential);
    forged.proof.verificationMethod = 'did:key:z6MkrJVnaZkeFzdQyMZu1cgjg7k1pZZ6pvBQ7XJPt4swbTQ2#x';
    const result = await t.call('POST', '/v1/verify', { body: { credential: forged } });
    expect(result.json.verdict).toBe('invalid');
  });

  it('explains typos and unknown codes', async () => {
    expect((await t.call('GET', '/v1/verify/not-a-code')).json.error.code).toBe('INVALID_CODE');
    const code: string = credential.code;
    const typo = code.slice(0, 3) + (code[3] === 'A' ? 'B' : 'A') + code.slice(4);
    expect((await t.call('GET', `/v1/verify/${typo}`)).status).toBe(400);
  });

  it('counts verifications for the issuer', async () => {
    const detail = await t.call('GET', `/v1/credentials/${credential.id}`, { token: admin });
    expect(detail.json.verifications).toBeGreaterThanOrEqual(3);
    // The tampered copy presented earlier is recorded too: the issuer sees fraud attempts.
    expect(detail.json.events.map((event: any) => event.verdict)).toEqual(
      expect.arrayContaining(['verified', 'invalid']),
    );
    const dashboard = await t.call('GET', '/v1/dashboard', { token: admin });
    expect(dashboard.json.totals.issued).toBe(1);
    expect(dashboard.json.daily).toHaveLength(30);
  });

  it('serves a QR code of the verification link', async () => {
    const qr = await t.call('GET', `/v1/credentials/${credential.code}/qr.svg`);
    expect(qr.status).toBe(200);
    expect(qr.headers['content-type']).toContain('image/svg+xml');
    expect(qr.body).toContain('<svg');
  });

  it('revokes through the signed status list', async () => {
    const viewer = await t.call('POST', '/v1/team', {
      token: admin,
      body: { name: 'Officer', email: 'officer@nbu.test', role: 'issuer' },
    });
    const officer = await t.login('officer@nbu.test', viewer.json.temporaryPassword);
    const denied = await t.call('POST', `/v1/credentials/${credential.id}/revoke`, {
      token: officer,
      body: { reason: 'issued_in_error' },
    });
    expect(denied.status).toBe(403);

    const revoked = await t.call('POST', `/v1/credentials/${credential.id}/revoke`, {
      token: admin,
      body: { reason: 'academic_misconduct', note: 'Board decision 2026/14' },
    });
    expect(revoked.json.status).toBe('revoked');

    const result = await t.call('GET', `/v1/verify/${credential.code}`);
    expect(result.json.report.verdict).toBe('revoked');
    expect(result.json.revocation.reason).toBe('Academic or professional misconduct');
    expect(result.json.ledger.map((entry: any) => entry.type)).toEqual([
      'credential.issued',
      'credential.revoked',
    ]);

    const entry = result.json.credential.credentialStatus;
    const list = await t.call('GET', entry.statusListCredential.replace(PUBLIC_URL, ''));
    expect(list.json.type).toContain('BitstringStatusListCredential');
    const bits = await decodeStatusList(list.json.credentialSubject.encodedList);
    expect(getStatusBit(bits, Number(entry.statusListIndex))).toBe(true);

    const again = await t.call('POST', `/v1/credentials/${credential.id}/revoke`, {
      token: admin,
      body: { reason: 'other' },
    });
    expect(again.status).toBe(400);
  });
});

describe('batches, search and export', () => {
  it('issues a batch atomically and rejects bad rows', async () => {
    const bad = await t.call('POST', '/v1/credentials/batch', {
      token: admin,
      body: {
        templateId,
        recipients: [{ name: 'Valid Person' }, { name: '', email: 'not-an-email' }],
      },
    });
    expect(bad.status).toBe(400);
    expect(bad.json.error.details.map((detail: any) => detail.field)).toEqual(
      expect.arrayContaining(['recipients.1.name', 'recipients.1.email']),
    );

    const names = Array.from({ length: 40 }, (_, i) => `Graduate ${String(i + 1).padStart(2, '0')}`);
    const batch = await t.call('POST', '/v1/credentials/batch', {
      token: admin,
      body: {
        templateId,
        name: 'Convocation 2026',
        source: 'csv',
        recipients: names.map((name, i) => ({ name, learnerId: `L-${i}`, completedOn: '2026-06-30' })),
      },
    });
    expect(batch.status).toBe(201);
    expect(batch.json.credentials).toHaveLength(40);
    expect(new Set(batch.json.credentials.map((c: any) => c.code)).size).toBe(40);

    const batches = await t.call('GET', '/v1/batches', { token: admin });
    expect(batches.json[0]).toMatchObject({ name: 'Convocation 2026', count: 40, source: 'csv' });
  });

  it('searches by name, learner ID and code', async () => {
    const byName = await t.call('GET', '/v1/credentials?q=graduate%2007', { token: admin });
    expect(byName.json.total).toBe(1);
    const code = byName.json.items[0].formattedCode;
    const byCode = await t.call('GET', `/v1/credentials?q=${code}`, { token: admin });
    expect(byCode.json.items[0].recipientName).toBe('Graduate 07');
    const revoked = await t.call('GET', '/v1/credentials?status=revoked', { token: admin });
    expect(revoked.json.total).toBe(1);
  });

  it('exports CSV with verification links', async () => {
    const csv = await t.call('GET', '/v1/credentials/export.csv?q=graduate', { token: admin });
    expect(csv.headers['content-type']).toContain('text/csv');
    const lines = csv.body.trim().split('\r\n');
    expect(lines).toHaveLength(41);
    expect(lines[1]).toContain(`${PUBLIC_URL}/v/`);
  });
});

describe('expiry', () => {
  it('reports expired certifications', async () => {
    const template = await t.call('POST', '/v1/templates', {
      token: admin,
      body: {
        name: 'First Aid Certification',
        achievementType: 'Certification',
        description: 'Valid for two years.',
        validityMonths: 24,
        design: DESIGN,
      },
    });
    const old = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: { templateId: template.json.id, recipient: { name: 'Old Timer', validFrom: '2020-01-10' } },
    });
    expect(old.json.validUntil).toBe('2022-01-10T00:00:00.000Z');
    expect(old.json.status).toBe('expired');
    const result = await t.call('GET', `/v1/verify/${old.json.code}`);
    expect(result.json.report.verdict).toBe('expired');

    const bad = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: {
        templateId: template.json.id,
        recipient: { name: 'X', validFrom: '2026-02-01', validUntil: '2026-01-01' },
      },
    });
    expect(bad.status).toBe(400);
  });
});

describe('signing keys', () => {
  it('keeps old credentials valid after a rotation', async () => {
    const before = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: { templateId, recipient: { name: 'Before Rotation' } },
    });
    const keys = await t.call('POST', '/v1/organization/keys/rotate', { token: admin });
    expect(keys.json.map((key: any) => [key.keyId, key.status])).toEqual([
      ['key-2', 'active'],
      ['key-1', 'retired'],
    ]);
    const after = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: { templateId, recipient: { name: 'After Rotation' } },
    });
    const vBefore = await t.call('GET', `/v1/verify/${before.json.code}`);
    const vAfter = await t.call('GET', `/v1/verify/${after.json.code}`);
    expect(vBefore.json.report.verdict).toBe('verified');
    expect(vBefore.json.credential.proof.verificationMethod).toMatch(/#key-1$/);
    expect(vAfter.json.credential.proof.verificationMethod).toMatch(/#key-2$/);
  });

  it('re-signs what a compromised key signed', async () => {
    const keys = await t.call('GET', '/v1/organization/keys', { token: admin });
    const key1 = keys.json.find((key: any) => key.keyId === 'key-1');
    const sample = await t.call('GET', '/v1/credentials?q=Before%20Rotation', { token: admin });
    const code = sample.json.items[0].code;
    const oldDocument = (await t.call('GET', `/v1/verify/${code}`)).json.credential;

    const revoked = await t.call('POST', `/v1/organization/keys/${key1.id}/revoke`, {
      token: admin,
      body: { resign: true },
    });
    expect(revoked.json.resigned).toBeGreaterThan(40);

    const did = await t.call('GET', '/issuers/northbridge/did.json');
    expect(did.json.assertionMethod).not.toContain(key1.verificationMethod);

    const fresh = await t.call('GET', `/v1/verify/${code}`);
    expect(fresh.json.report.verdict).toBe('verified');
    expect(fresh.json.credential.proof.verificationMethod).toMatch(/#key-2$/);
    expect(fresh.json.ledger.map((entry: any) => entry.type)).toContain('credential.resigned');

    // A copy someone downloaded before the compromise no longer verifies.
    const stale = await t.call('POST', '/v1/verify', { body: { credential: oldDocument } });
    expect(stale.json.verdict).toBe('invalid');
    expect(stale.json.checks.find((check: any) => check.id === 'signature').detail).toMatch(
      /revoked the key/,
    );

    // Revoked credentials are re-signed too and still read as revoked: the status list was re-signed as well.
    const revokedOne = await t.call('GET', '/v1/credentials?status=revoked', { token: admin });
    const status = await t.call('GET', `/v1/verify/${revokedOne.json.items[0].code}`);
    expect(status.json.report.verdict).toBe('revoked');
  });
});

describe('API keys and permissions', () => {
  it('issues with a scoped API key and refuses other scopes', async () => {
    const created = await t.call('POST', '/v1/api-keys', {
      token: admin,
      body: { name: 'Student information system', scopes: ['credentials:issue', 'templates:read'] },
    });
    expect(created.status).toBe(201);
    const key = created.json.key as string;
    expect(key).toMatch(/^csk_/);

    const templates = await t.call('GET', '/v1/templates', { token: key });
    expect(templates.status).toBe(200);
    const issued = await t.call('POST', '/v1/credentials', {
      token: key,
      body: { templateId, recipient: { name: 'Via API' } },
    });
    expect(issued.status).toBe(201);
    expect((await t.call('GET', '/v1/credentials', { token: key })).json.error.code).toBe(
      'INSUFFICIENT_SCOPE',
    );
    expect((await t.call('GET', '/v1/team', { token: key })).json.error.code).toBe('API_KEY_NOT_ALLOWED');

    await t.call('DELETE', `/v1/api-keys/${created.json.apiKey.id}`, { token: admin });
    expect((await t.call('GET', '/v1/templates', { token: key })).status).toBe(401);
  });

  it('keeps organisations apart', async () => {
    const other = await t.call('POST', '/v1/auth/register', {
      body: {
        organization: { name: 'Other Academy', kind: 'training_center' },
        admin: { name: 'Other', email: 'admin@other.test', password: PASSWORD },
      },
    });
    const list = await t.call('GET', '/v1/credentials', { token: admin });
    const id = list.json.items[0].id;
    expect((await t.call('GET', `/v1/credentials/${id}`, { token: other.json.token })).status).toBe(404);
    expect(
      (
        await t.call('POST', `/v1/credentials/${id}/revoke`, {
          token: other.json.token,
          body: { reason: 'other' },
        })
      ).status,
    ).toBe(404);
  });

  it('ends sessions when a member is deactivated', async () => {
    const team = await t.call('GET', '/v1/team', { token: admin });
    const officer = team.json.find((member: any) => member.email === 'officer@nbu.test');
    await t.call('PATCH', `/v1/team/${officer.id}`, { token: admin, body: { role: 'viewer' } });
    const { json } = await t.call('POST', '/v1/team', {
      token: admin,
      body: { name: 'Temp', email: 'temp@nbu.test', role: 'viewer' },
    });
    const temp = await t.login('temp@nbu.test', json.temporaryPassword);
    const viewerIssue = await t.call('POST', '/v1/credentials', {
      token: temp,
      body: { templateId, recipient: { name: 'Nope' } },
    });
    expect(viewerIssue.status).toBe(403);
    await t.call('PATCH', `/v1/team/${json.member.id}`, { token: admin, body: { active: false } });
    expect((await t.call('GET', '/v1/auth/me', { token: temp })).status).toBe(401);
  });
});

describe('suspension and transparency', () => {
  it('marks a suspended issuer’s credentials as untrusted and blocks issuing', async () => {
    const issued = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: { templateId, recipient: { name: 'Before Suspension' } },
    });
    await t.call('POST', `/v1/admin/organizations/${orgId}/review`, {
      token: platform,
      body: { status: 'suspended', note: 'Investigation' },
    });
    const result = await t.call('GET', `/v1/verify/${issued.json.code}`);
    expect(result.json.report.verdict).toBe('untrusted');
    const blocked = await t.call('POST', '/v1/credentials', {
      token: admin,
      body: { templateId, recipient: { name: 'After' } },
    });
    expect(blocked.json.error.code).toBe('ISSUER_SUSPENDED');
    await t.call('POST', `/v1/admin/organizations/${orgId}/review`, {
      token: platform,
      body: { status: 'verified' },
    });
  });

  it('keeps an intact, verifiable ledger and detects tampering', async () => {
    const verified = await t.call('GET', '/v1/ledger/verify');
    expect(verified.json.ok).toBe(true);
    expect(verified.json.length).toBeGreaterThan(50);

    await t.db.query("UPDATE ledger SET subject = 'FORGED' WHERE seq = 5");
    const broken = await t.call('GET', '/v1/ledger/verify');
    expect(broken.json).toMatchObject({ ok: false, brokenAt: 5, reason: 'hash' });
  });
});

describe('public directory and achievements', () => {
  it('lists verified issuers and resolves achievement ids', async () => {
    const directory = await t.call('GET', '/v1/issuers');
    expect(directory.json.map((issuer: any) => issuer.slug)).toEqual(['northbridge']);
    const { json } = await t.call('GET', '/v1/credentials?pageSize=1', { token: admin });
    const document = (await t.call('GET', `/v1/credentials/${json.items[0].id}`, { token: admin })).json
      .document as JsonObject;
    const achievementId = ((document.credentialSubject as JsonObject).achievement as JsonObject).id as string;
    const achievement = await t.call('GET', achievementId.replace(PUBLIC_URL, ''));
    expect(achievement.json).toMatchObject({ type: ['Achievement'], creator: { slug: 'northbridge' } });
  });
});
