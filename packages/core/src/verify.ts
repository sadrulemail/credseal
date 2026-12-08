import { isJsonObject, type JsonObject, type JsonValue } from './canonical.js';
import { summarizeCredential, VC_CONTEXT_V1, VC_CONTEXT_V2, type CredentialSummary } from './credential.js';
import { findProof, verifyDocument } from './data-integrity.js';
import { controllerOf, resolveAssertionKey, resolveDidKey } from './did.js';
import { canonicalHash } from './hash.js';
import { decodeStatusList, getStatusBit } from './status-list.js';

export type CheckStatus = 'pass' | 'fail' | 'warn' | 'skip';
export type CheckId = 'structure' | 'signature' | 'issuer' | 'status' | 'validity';

export interface VerificationCheck {
  id: CheckId;
  status: CheckStatus;
  label: string;
  detail: string;
}

/**
 * The overall answer, in order of precedence:
 * - `invalid`: malformed, or the signature does not match (altered or forged)
 * - `untrusted`: authentic signature, but the platform has suspended the issuer
 * - `revoked` / `suspended`: the issuer withdrew the credential
 * - `expired` / `not_yet_valid`: outside its validity period
 * - `verified`: everything checks out (warnings may still apply, such as an unvetted issuer)
 */
export type Verdict =
  'verified' | 'revoked' | 'suspended' | 'expired' | 'not_yet_valid' | 'untrusted' | 'invalid';

export interface IssuerTrust {
  name: string;
  status: 'verified' | 'pending' | 'suspended';
  website?: string | null;
  accreditation?: string | null;
}

export interface VerificationReport {
  verdict: Verdict;
  checks: VerificationCheck[];
  summary: CredentialSummary | null;
  /** Short digest of the signed content, printed on the certificate: `A1B2-C3D4-E5F6-0718`. */
  fingerprint: string | null;
  issuerTrust: IssuerTrust | null;
  checkedAt: string;
}

export interface VerifierDependencies {
  /** Fetches a DID document (`did:web`). `did:key` is resolved locally. Null when not found. */
  resolveDid(did: string): Promise<unknown>;
  /** Fetches a status list credential by URL. Null when unreachable. */
  fetchStatusList(url: string): Promise<unknown>;
  /** What this platform knows about the issuer, if anything. */
  issuerTrust?(did: string): Promise<IssuerTrust | null>;
  now?: () => Date;
}

const asList = (value: JsonValue | undefined): JsonValue[] =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];

export function credentialFingerprint(credential: JsonObject): string {
  const { proof: _proof, ...unsecured } = credential;
  return canonicalHash(unsecured).slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-');
}

function issuerIdOf(credential: JsonObject): string | null {
  const issuer = credential.issuer;
  if (typeof issuer === 'string') return issuer;
  return isJsonObject(issuer) && typeof issuer.id === 'string' ? issuer.id : null;
}

function structureProblem(credential: unknown): string | null {
  if (!isJsonObject(credential)) return 'This is not a JSON credential.';
  const contexts = asList(credential['@context']);
  if (contexts[0] !== VC_CONTEXT_V2 && contexts[0] !== VC_CONTEXT_V1) {
    return 'It does not use the W3C Verifiable Credentials context.';
  }
  if (!asList(credential.type).includes('VerifiableCredential')) {
    return 'It is not typed as a VerifiableCredential.';
  }
  if (!issuerIdOf(credential)) return 'It does not name an issuer.';
  if (!credential.credentialSubject) return 'It has no credential subject.';
  if (!findProof(credential)) return 'It carries no eddsa-jcs-2022 Data Integrity proof.';
  return null;
}

const KEY_PROBLEMS = {
  'not-found': "The signing key is not listed in the issuer's DID document.",
  revoked: 'The issuer has revoked the key this credential was signed with.',
  'not-authorized': 'The signing key is not authorised to issue credentials (assertionMethod).',
  unsupported: 'The signing key uses an unsupported format.',
} as const;

/**
 * Verifies a credential end to end: structure, issuer signature (eddsa-jcs-2022 against the
 * issuer's DID), issuer standing, revocation (Bitstring Status List) and validity period.
 * Pure and isomorphic: the API and the browser both run exactly this code.
 */
export async function verifyCredential(
  credential: unknown,
  deps: VerifierDependencies,
): Promise<VerificationReport> {
  const now = deps.now?.() ?? new Date();
  const checkedAt = now.toISOString();
  const checks: VerificationCheck[] = [];
  const summary = summarizeCredential(credential);

  const problem = structureProblem(credential);
  if (problem || !isJsonObject(credential)) {
    checks.push({ id: 'structure', status: 'fail', label: 'Credential format', detail: problem ?? '' });
    for (const [id, label] of [
      ['signature', 'Issuer signature'],
      ['issuer', 'Issuer identity'],
      ['status', 'Revocation status'],
      ['validity', 'Validity period'],
    ] as const) {
      checks.push({ id, status: 'skip', label, detail: 'Not checked: the credential is malformed.' });
    }
    return { verdict: 'invalid', checks, summary, fingerprint: null, issuerTrust: null, checkedAt };
  }
  checks.push({
    id: 'structure',
    status: 'pass',
    label: 'Credential format',
    detail: 'W3C Verifiable Credential with an eddsa-jcs-2022 Data Integrity proof.',
  });

  const issuerId = issuerIdOf(credential)!;
  const proof = findProof(credential)!;
  const didCache = new Map<string, Promise<unknown>>();
  const resolve = (did: string) => {
    if (!didCache.has(did)) {
      didCache.set(
        did,
        did.startsWith('did:key:')
          ? Promise.resolve(resolveDidKey(did))
          : deps.resolveDid(did).catch(() => null),
      );
    }
    return didCache.get(did)!;
  };

  /** Verifies any document's proof as made by `issuerId`; returns a problem or null. */
  const checkSignature = async (document: JsonObject): Promise<string | null> => {
    const docProof = findProof(document);
    if (!docProof) return 'No proof found.';
    if (controllerOf(docProof.verificationMethod) !== issuerId) {
      return 'It was signed with a key that does not belong to the stated issuer.';
    }
    if (docProof.proofPurpose !== 'assertionMethod') return 'The proof purpose is not assertionMethod.';
    const didDocument = await resolve(issuerId);
    if (!didDocument) return `The issuer's DID (${issuerId}) could not be resolved.`;
    const key = resolveAssertionKey(didDocument, docProof.verificationMethod);
    if (!key.ok) return KEY_PROBLEMS[key.reason];
    const result = verifyDocument(document, key.publicKey);
    if (result.verified) return null;
    return result.reason === 'bad-signature'
      ? 'The content does not match the signature: it was altered after issuance, or forged.'
      : 'The signature is malformed.';
  };

  const signatureProblem = await checkSignature(credential);
  checks.push(
    signatureProblem
      ? { id: 'signature', status: 'fail', label: 'Issuer signature', detail: signatureProblem }
      : {
          id: 'signature',
          status: 'pass',
          label: 'Issuer signature',
          detail: `Signed by ${proof.verificationMethod}; not a single character has changed since.`,
        },
  );

  let issuerTrust: IssuerTrust | null = null;
  if (deps.issuerTrust) {
    issuerTrust = await deps.issuerTrust(issuerId).catch(() => null);
    const name = issuerTrust?.name ?? summary?.issuer.name ?? issuerId;
    if (!issuerTrust) {
      checks.push({
        id: 'issuer',
        status: 'warn',
        label: 'Issuer identity',
        detail: `${name} is not registered on this platform. Confirm that ${issuerId} belongs to the institution.`,
      });
    } else if (issuerTrust.status === 'verified') {
      checks.push({
        id: 'issuer',
        status: 'pass',
        label: 'Issuer identity',
        detail: `${issuerTrust.name} is a verified issuer${issuerTrust.accreditation ? ` (${issuerTrust.accreditation})` : ''}.`,
      });
    } else if (issuerTrust.status === 'pending') {
      checks.push({
        id: 'issuer',
        status: 'warn',
        label: 'Issuer identity',
        detail: `${issuerTrust.name} has registered, but its identity has not been verified yet.`,
      });
    } else {
      checks.push({
        id: 'issuer',
        status: 'fail',
        label: 'Issuer identity',
        detail: `${issuerTrust.name} has been suspended: its credentials are no longer trusted.`,
      });
    }
  } else {
    checks.push({
      id: 'issuer',
      status: 'skip',
      label: 'Issuer identity',
      detail: 'No issuer registry was consulted.',
    });
  }

  let statusFlag: 'revoked' | 'suspended' | null = null;
  const entries = asList(credential.credentialStatus).filter(
    (entry): entry is JsonObject => isJsonObject(entry) && entry.type === 'BitstringStatusListEntry',
  );
  if (signatureProblem) {
    checks.push({ id: 'status', status: 'skip', label: 'Revocation status', detail: 'Not checked.' });
  } else if (!entries.length) {
    checks.push({
      id: 'status',
      status: 'skip',
      label: 'Revocation status',
      detail: 'The credential does not use a status list, so it cannot be revoked.',
    });
  } else {
    let statusProblem: string | null = null;
    for (const entry of entries) {
      const url = typeof entry.statusListCredential === 'string' ? entry.statusListCredential : null;
      const index = Number(entry.statusListIndex);
      if (!url || !Number.isInteger(index) || index < 0) {
        statusProblem = 'The status entry is malformed.';
        continue;
      }
      const list = await deps.fetchStatusList(url).catch(() => null);
      if (!isJsonObject(list) || !isJsonObject(list.credentialSubject)) {
        statusProblem = 'The status list could not be retrieved.';
        continue;
      }
      if (issuerIdOf(list) !== issuerId || (await checkSignature(list))) {
        statusProblem = 'The status list is not validly signed by the issuer.';
        continue;
      }
      const subject = list.credentialSubject;
      if (subject.statusPurpose !== entry.statusPurpose || typeof subject.encodedList !== 'string') {
        statusProblem = 'The status list does not match the entry.';
        continue;
      }
      try {
        const bits = await decodeStatusList(subject.encodedList);
        if (getStatusBit(bits, index)) {
          statusFlag = entry.statusPurpose === 'suspension' ? 'suspended' : 'revoked';
        }
      } catch {
        statusProblem = 'The status list could not be decoded.';
      }
    }
    if (statusFlag) {
      checks.push({
        id: 'status',
        status: 'fail',
        label: 'Revocation status',
        detail:
          statusFlag === 'revoked'
            ? 'The issuer has revoked this credential.'
            : 'The issuer has temporarily suspended this credential.',
      });
    } else if (statusProblem) {
      checks.push({ id: 'status', status: 'warn', label: 'Revocation status', detail: statusProblem });
    } else {
      checks.push({
        id: 'status',
        status: 'pass',
        label: 'Revocation status',
        detail: 'Not revoked: checked against the issuer’s signed status list just now.',
      });
    }
  }

  let validity: 'expired' | 'not_yet_valid' | null = null;
  const validFrom = typeof credential.validFrom === 'string' ? Date.parse(credential.validFrom) : NaN;
  const validUntil = typeof credential.validUntil === 'string' ? Date.parse(credential.validUntil) : NaN;
  if (!Number.isNaN(validFrom) && validFrom > now.getTime()) {
    validity = 'not_yet_valid';
    checks.push({
      id: 'validity',
      status: 'fail',
      label: 'Validity period',
      detail: `Not valid until ${credential.validFrom}.`,
    });
  } else if (!Number.isNaN(validUntil) && validUntil < now.getTime()) {
    validity = 'expired';
    checks.push({
      id: 'validity',
      status: 'fail',
      label: 'Validity period',
      detail: `Expired on ${credential.validUntil}.`,
    });
  } else {
    checks.push({
      id: 'validity',
      status: 'pass',
      label: 'Validity period',
      detail: Number.isNaN(validUntil)
        ? 'Valid, with no expiry date.'
        : `Valid until ${credential.validUntil}.`,
    });
  }

  const verdict: Verdict = signatureProblem
    ? 'invalid'
    : issuerTrust?.status === 'suspended'
      ? 'untrusted'
      : (statusFlag ?? validity ?? 'verified');

  return {
    verdict,
    checks,
    summary,
    fingerprint: credentialFingerprint(credential),
    issuerTrust,
    checkedAt,
  };
}
