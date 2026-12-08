import { describe, expect, it } from 'vitest';
import {
  canonicalize,
  publicKeyFromMultibase,
  publicKeyFromSecret,
  publicKeyToMultibase,
  secretKeyFromMultibase,
  sha256Hex,
  signDocument,
  verifyDocument,
  type JsonObject,
} from '../src/index.js';

/**
 * Test vector from W3C "Data Integrity EdDSA Cryptosuites v1.0" (Recommendation, 15 May 2025),
 * Appendix B, "Representation: eddsa-jcs-2022". Ed25519 is deterministic, so an implementation
 * that follows the specification reproduces the published proofValue exactly.
 */
const PUBLIC_KEY = 'z6MkrJVnaZkeFzdQyMZu1cgjg7k1pZZ6pvBQ7XJPt4swbTQ2';
const SECRET_KEY = 'z3u2en7t5LR2WtQH5PfFqMqwVHBeXouLzo6haApm8XHqvjxq';
const CONTEXT = ['https://www.w3.org/ns/credentials/v2', 'https://www.w3.org/ns/credentials/examples/v2'];

const unsecured: JsonObject = {
  '@context': CONTEXT,
  id: 'urn:uuid:58172aac-d8ba-11ed-83dd-0b3aef56cc33',
  type: ['VerifiableCredential', 'AlumniCredential'],
  name: 'Alumni Credential',
  description: 'A minimum viable example of an Alumni Credential.',
  issuer: 'https://vc.example/issuers/5678',
  validFrom: '2023-01-01T00:00:00Z',
  credentialSubject: { id: 'did:example:abcdefgh', alumniOf: 'The School of Examples' },
};

const verificationMethod = `did:key:${PUBLIC_KEY}#${PUBLIC_KEY}`;
const created = '2023-02-24T23:36:38Z';

describe('W3C eddsa-jcs-2022 test vector', () => {
  it('decodes the published Multikey pair', () => {
    const secret = secretKeyFromMultibase(SECRET_KEY);
    expect(publicKeyToMultibase(publicKeyFromSecret(secret))).toBe(PUBLIC_KEY);
  });

  it('hashes the canonical credential and proof configuration as published', () => {
    expect(sha256Hex(canonicalize(unsecured))).toBe(
      '59b7cb6251b8991add1ce0bc83107e3db9dbbab5bd2c28f687db1a03abc92f19',
    );
    const proofConfig = {
      type: 'DataIntegrityProof',
      cryptosuite: 'eddsa-jcs-2022',
      created,
      verificationMethod,
      proofPurpose: 'assertionMethod',
      '@context': CONTEXT,
    };
    expect(sha256Hex(canonicalize(proofConfig))).toBe(
      '66ab154f5c2890a140cb8388a22a160454f80575f6eae09e5a097cabe539a1db',
    );
  });

  it('produces the published proofValue and verifies it', () => {
    const signed = signDocument(unsecured, secretKeyFromMultibase(SECRET_KEY), {
      verificationMethod,
      created,
    });
    expect(signed.proof.proofValue).toBe(
      'z2HnFSSPPBzR36zdDgK8PbEHeXbR56YF24jwMpt3R1eHXQzJDMWS93FCzpvJpwTWd3GAVFuUfjoJdcnTMuVor51aX',
    );
    expect(signed.proof['@context']).toEqual(CONTEXT);
    expect(verifyDocument(signed, publicKeyFromMultibase(PUBLIC_KEY))).toEqual({ verified: true });
  });
});
