import { concatBytes } from '@noble/hashes/utils.js';
import { canonicalize, isJsonObject, type JsonObject, type JsonValue } from './canonical.js';
import { fromMultibase58, toMultibase58 } from './encoding.js';
import { sha256Bytes } from './hash.js';
import { ed25519Sign, ed25519Verify } from './keys.js';

export const CRYPTOSUITE = 'eddsa-jcs-2022';

/** A W3C Data Integrity proof made with the `eddsa-jcs-2022` cryptosuite. */
export interface DataIntegrityProof {
  '@context'?: JsonValue;
  type: 'DataIntegrityProof';
  cryptosuite: typeof CRYPTOSUITE;
  created?: string;
  verificationMethod: string;
  proofPurpose: string;
  proofValue: string;
}

export interface ProofOptions {
  verificationMethod: string;
  /** ISO 8601 date-time, seconds precision. Defaults to now. */
  created?: string;
  proofPurpose?: string;
}

/** ISO 8601 date-time without milliseconds, the form used across verifiable credentials. */
export function isoSeconds(date: Date = new Date()): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** hashData = SHA-256(JCS(proofConfig)) ‖ SHA-256(JCS(document)), as specified in VC-DI-EdDSA §3.3.4. */
function hashData(proofConfig: JsonObject, unsecured: JsonObject): Uint8Array {
  return concatBytes(sha256Bytes(canonicalize(proofConfig)), sha256Bytes(canonicalize(unsecured)));
}

function withoutProof(document: JsonObject): JsonObject {
  const { proof: _proof, ...rest } = document;
  return rest;
}

/**
 * Adds an `eddsa-jcs-2022` Data Integrity proof (W3C VC-DI-EdDSA v1.0, §3.3.1) to `document`.
 * Any existing proof is replaced.
 */
export function signDocument<T extends JsonObject>(
  document: T,
  secretKey: Uint8Array,
  options: ProofOptions,
): T & { proof: DataIntegrityProof } {
  const unsecured = withoutProof(document);
  const proofConfig: JsonObject = {
    type: 'DataIntegrityProof',
    cryptosuite: CRYPTOSUITE,
    created: options.created ?? isoSeconds(),
    verificationMethod: options.verificationMethod,
    proofPurpose: options.proofPurpose ?? 'assertionMethod',
  };
  if (unsecured['@context'] !== undefined) proofConfig['@context'] = unsecured['@context'];
  const signature = ed25519Sign(hashData(proofConfig, unsecured), secretKey);
  const proof = { ...proofConfig, proofValue: toMultibase58(signature) } as unknown as DataIntegrityProof;
  return { ...(unsecured as T), proof };
}

/** Returns the document's `eddsa-jcs-2022` proof, or null when it has none. */
export function findProof(document: unknown): DataIntegrityProof | null {
  if (!isJsonObject(document)) return null;
  const proofs = Array.isArray(document.proof) ? document.proof : [document.proof];
  for (const proof of proofs) {
    if (
      isJsonObject(proof) &&
      proof.type === 'DataIntegrityProof' &&
      proof.cryptosuite === CRYPTOSUITE &&
      typeof proof.verificationMethod === 'string' &&
      typeof proof.proofValue === 'string' &&
      typeof proof.proofPurpose === 'string'
    ) {
      return proof as unknown as DataIntegrityProof;
    }
  }
  return null;
}

function contextStartsWith(documentContext: JsonValue | undefined, proofContext: JsonValue): boolean {
  const doc = Array.isArray(documentContext) ? documentContext : [documentContext ?? null];
  const proof = Array.isArray(proofContext) ? proofContext : [proofContext];
  return proof.every((entry, index) => canonicalize(entry) === canonicalize(doc[index] ?? null));
}

export type ProofCheck =
  | { verified: true }
  | { verified: false; reason: 'no-proof' | 'context-mismatch' | 'malformed-signature' | 'bad-signature' };

/**
 * Verifies the `eddsa-jcs-2022` proof of `document` against `publicKey` (VC-DI-EdDSA §3.3.2).
 * The caller resolves `proof.verificationMethod` to the key and decides whether it may sign.
 */
export function verifyDocument(document: unknown, publicKey: Uint8Array): ProofCheck {
  const proof = findProof(document);
  if (!proof || !isJsonObject(document)) return { verified: false, reason: 'no-proof' };
  const unsecured = withoutProof(document);
  const { proofValue, ...proofOptions } = proof as unknown as JsonObject & { proofValue: string };
  if (proofOptions['@context'] !== undefined) {
    if (!contextStartsWith(unsecured['@context'], proofOptions['@context'])) {
      return { verified: false, reason: 'context-mismatch' };
    }
    unsecured['@context'] = proofOptions['@context'];
  }
  let signature: Uint8Array;
  try {
    signature = fromMultibase58(proofValue);
  } catch {
    return { verified: false, reason: 'malformed-signature' };
  }
  if (signature.length !== 64) return { verified: false, reason: 'malformed-signature' };
  return ed25519Verify(signature, hashData(proofOptions, unsecured), publicKey)
    ? { verified: true }
    : { verified: false, reason: 'bad-signature' };
}
