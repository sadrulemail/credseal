import { describe, expect, it } from 'vitest';
import {
  buildCredential,
  buildDidDocument,
  canonicalize,
  createStatusBits,
  credentialMatchesEmail,
  csvCell,
  csvToRecords,
  decodeStatusList,
  didKeyFromPublicKey,
  didWeb,
  didWebToUrl,
  encodeStatusList,
  formatCode,
  fromBase58,
  generateKeyPair,
  generateVerificationCode,
  getStatusBit,
  GENESIS_HASH,
  ledgerEntryHash,
  normalizeCode,
  parseCsv,
  resolveAssertionKey,
  setStatusBit,
  signDocument,
  statusListEntry,
  summarizeCredential,
  toBase58,
  verifyDocument,
  verifyLedgerChain,
} from '../src/index.js';

describe('canonicalize (RFC 8785)', () => {
  it('sorts keys by UTF-16 code units and drops undefined members', () => {
    expect(canonicalize({ b: 1, a: [true, null], c: undefined, é: 'x', Z: 2 })).toBe(
      '{"Z":2,"a":[true,null],"b":1,"é":"x"}',
    );
  });

  it('serialises numbers like ECMAScript', () => {
    expect(canonicalize([1e21, 0.1, -0, 1.5e-7])).toBe('[1e+21,0.1,0,1.5e-7]');
  });

  it('refuses values JSON cannot represent', () => {
    expect(() => canonicalize({ n: Number.NaN })).toThrow();
    expect(() => canonicalize(new Date())).toThrow();
  });
});

describe('base58btc', () => {
  it('round-trips bytes, keeping leading zeros', () => {
    const bytes = Uint8Array.of(0, 0, 1, 2, 255, 128);
    expect(fromBase58(toBase58(bytes))).toEqual(bytes);
    expect(toBase58(Uint8Array.of(0, 0))).toBe('11');
  });
});

describe('Data Integrity proofs', () => {
  const keys = generateKeyPair();
  const { verificationMethod } = didKeyFromPublicKey(keys.publicKey);
  const document = {
    '@context': ['https://www.w3.org/ns/credentials/v2'],
    name: 'Ayesha Rahman',
    grade: 'A+',
  };

  it('detects any change to the signed content', () => {
    const signed = signDocument(document, keys.secretKey, { verificationMethod });
    expect(verifyDocument(signed, keys.publicKey).verified).toBe(true);
    expect(verifyDocument({ ...signed, grade: 'A' }, keys.publicKey)).toEqual({
      verified: false,
      reason: 'bad-signature',
    });
    expect(verifyDocument({ ...signed, extra: 1 }, keys.publicKey).verified).toBe(false);
  });

  it('rejects another key and a tampered proof', () => {
    const signed = signDocument(document, keys.secretKey, { verificationMethod });
    expect(verifyDocument(signed, generateKeyPair().publicKey).verified).toBe(false);
    const moved = { ...signed, proof: { ...signed.proof, created: '2001-01-01T00:00:00Z' } };
    expect(verifyDocument(moved, keys.publicKey).verified).toBe(false);
  });
});

describe('did:web', () => {
  it('maps URLs to identifiers and back', () => {
    const did = didWeb('https://certs.example.edu', ['issuers', 'northbridge']);
    expect(did).toBe('did:web:certs.example.edu:issuers:northbridge');
    expect(didWebToUrl(did)).toBe('https://certs.example.edu/issuers/northbridge/did.json');
    expect(didWebToUrl('did:web:example.com')).toBe('https://example.com/.well-known/did.json');
    const local = didWeb('http://localhost:8280', ['issuers', 'x']);
    expect(local).toBe('did:web:localhost%3A8280:issuers:x');
    expect(didWebToUrl(local)).toBe('http://localhost:8280/issuers/x/did.json');
  });

  it('only lets active keys assert credentials', () => {
    const active = generateKeyPair();
    const old = generateKeyPair();
    const did = 'did:web:example.com:issuers:a';
    const doc = buildDidDocument(did, [
      { keyId: 'key-2', publicKey: active.publicKey },
      { keyId: 'key-1', publicKey: old.publicKey, revoked: '2026-01-01T00:00:00Z' },
    ]);
    const resolved = resolveAssertionKey(doc, `${did}#key-2`);
    expect(resolved.ok && resolved.publicKey).toEqual(active.publicKey);
    expect(resolveAssertionKey(doc, `${did}#key-1`)).toEqual({ ok: false, reason: 'revoked' });
    expect(resolveAssertionKey(doc, `${did}#key-9`)).toEqual({ ok: false, reason: 'not-found' });
  });
});

describe('Bitstring Status List', () => {
  it('sets bits left to right and survives GZIP + multibase encoding', async () => {
    const bits = createStatusBits();
    setStatusBit(bits, 0, true);
    setStatusBit(bits, 94_567, true);
    expect(bits[0]).toBe(0b1000_0000);
    const encoded = await encodeStatusList(bits);
    expect(encoded.startsWith('uH4sI')).toBe(true);
    const decoded = await decodeStatusList(encoded);
    expect(getStatusBit(decoded, 0)).toBe(true);
    expect(getStatusBit(decoded, 1)).toBe(false);
    expect(getStatusBit(decoded, 94_567)).toBe(true);
    setStatusBit(decoded, 94_567, false);
    expect(getStatusBit(decoded, 94_567)).toBe(false);
  });

  it('builds spec-shaped entries', () => {
    expect(statusListEntry({ listUrl: 'https://x/status/1', index: 7, purpose: 'revocation' })).toEqual({
      id: 'https://x/status/1#7',
      type: 'BitstringStatusListEntry',
      statusPurpose: 'revocation',
      statusListIndex: '7',
      statusListCredential: 'https://x/status/1',
    });
  });
});

describe('credentials', () => {
  const credential = buildCredential({
    id: 'https://verify.example/v/7K2M9QXD4TPA',
    issuer: { id: 'did:web:verify.example:issuers:nbu', name: 'Northbridge University' },
    validFrom: '2026-07-01T00:00:00Z',
    recipient: { name: 'আয়েশা রহমান', email: ' Ayesha@Example.com ', learnerId: 'NBU-2022-0042' },
    emailSalt: 'c2FsdA',
    achievement: {
      id: 'https://verify.example/achievements/1',
      type: 'BachelorDegree',
      name: 'Bachelor of Science in Computer Science',
      description: 'Four-year undergraduate degree.',
      fieldOfStudy: 'Computer Science',
    },
    grade: 'CGPA 3.82 / 4.00',
    completedOn: '2026-06-30',
  });

  it('is an Open Badges 3.0 credential with hashed e-mail', () => {
    expect(credential['@context']).toContain('https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json');
    expect(credential.type).toEqual(['VerifiableCredential', 'OpenBadgeCredential']);
    expect(JSON.stringify(credential)).not.toContain('Ayesha@Example.com');
    expect(credentialMatchesEmail(credential, 'ayesha@example.com')).toBe(true);
    expect(credentialMatchesEmail(credential, 'someone@example.com')).toBe(false);
  });

  it('summarises for display', () => {
    const summary = summarizeCredential(credential)!;
    expect(summary.recipient).toEqual({ name: 'আয়েশা রহমান', learnerId: 'NBU-2022-0042', hashedEmail: true });
    expect(summary.achievement.type).toBe('BachelorDegree');
    expect(summary.grade).toBe('CGPA 3.82 / 4.00');
    expect(summary.completedOn).toBe('2026-06-30');
    expect(summary.issuer.name).toBe('Northbridge University');
  });
});

describe('verification codes', () => {
  it('generates well-formed codes', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateVerificationCode();
      expect(normalizeCode(code)).toBe(code);
      expect(normalizeCode(formatCode(code).toLowerCase())).toBe(code);
    }
  });

  it('catches every single-symbol typo', () => {
    const code = generateVerificationCode();
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    for (let position = 0; position < code.length; position++) {
      for (const char of alphabet) {
        if (char === code[position]) continue;
        const typo = code.slice(0, position) + char + code.slice(position + 1);
        expect(normalizeCode(typo)).toBeNull();
      }
    }
  });

  it('reads O as 0 and I or L as 1', () => {
    const code = generateVerificationCode();
    const confusable = code.replace(/0/g, 'O').replace(/1/g, 'l');
    expect(normalizeCode(confusable)).toBe(code);
  });
});

describe('CSV', () => {
  it('parses quotes, commas, CRLF and a BOM', () => {
    expect(parseCsv('\uFEFFname,grade\r\n"Rahman, Ayesha","A ""plus"""\r\n\r\nBob,B\n')).toEqual([
      ['name', 'grade'],
      ['Rahman, Ayesha', 'A "plus"'],
      ['Bob', 'B'],
    ]);
  });

  it('matches headers loosely', () => {
    const { records } = csvToRecords('Recipient Name,Learner_ID\nAyesha,42');
    expect(records).toEqual([{ recipientname: 'Ayesha', learnerid: '42' }]);
  });

  it('neutralises formula injection on export', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('plain')).toBe('plain');
  });
});

describe('transparency ledger', () => {
  const entries = [1, 2, 3].reduce<(Parameters<typeof ledgerEntryHash>[0] & { hash: string })[]>(
    (chain, seq) => {
      const body = {
        seq,
        type: 'credential.issued',
        subject: `CODE${seq}`,
        issuer: 'did:web:x',
        payloadHash: 'ab'.repeat(32),
        createdAt: '2026-01-01T00:00:00Z',
        prevHash: chain.at(-1)?.hash ?? GENESIS_HASH,
      };
      return [...chain, { ...body, hash: ledgerEntryHash(body) }];
    },
    [],
  );

  it('accepts an intact chain and pinpoints tampering', () => {
    expect(verifyLedgerChain(entries)).toEqual({ ok: true });
    const tampered = entries.map((entry) => (entry.seq === 2 ? { ...entry, subject: 'FORGED' } : entry));
    expect(verifyLedgerChain(tampered)).toEqual({ ok: false, brokenAt: 2, reason: 'hash' });
    expect(verifyLedgerChain([entries[0]!, entries[2]!])).toMatchObject({ ok: false, brokenAt: 3 });
  });
});
