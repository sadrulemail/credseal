import { isJsonObject } from './canonical.js';
import { publicKeyFromMultibase, publicKeyToMultibase } from './keys.js';

export const DID_CONTEXT = ['https://www.w3.org/ns/did/v1', 'https://w3id.org/security/multikey/v1'];

export interface VerificationMethod {
  id: string;
  type: 'Multikey';
  controller: string;
  publicKeyMultibase: string;
  /** Set on keys the issuer has revoked (for example after a compromise). */
  revoked?: string;
}

export interface DidDocument {
  '@context': string[];
  id: string;
  alsoKnownAs?: string[];
  verificationMethod: VerificationMethod[];
  assertionMethod: string[];
  service?: { id: string; type: string; serviceEndpoint: string }[];
}

/** Hosts that may serve `did:web` documents over plain HTTP: local development only. */
function isLocalHost(host: string): boolean {
  const name = host.replace(/:\d+$/, '').toLowerCase();
  return name === 'localhost' || name === '127.0.0.1' || name === '[::1]' || name.endsWith('.localhost');
}

/**
 * The `did:web` identifier for a document served under `baseUrl` at `path`.
 * `didWeb('https://certs.example.edu', ['issuers', 'northbridge'])` gives
 * `did:web:certs.example.edu:issuers:northbridge`, resolved from `/issuers/northbridge/did.json`.
 */
export function didWeb(baseUrl: string, path: string[] = []): string {
  const url = new URL(baseUrl);
  const host = encodeURIComponent(url.host);
  return ['did:web', host, ...path.map(encodeURIComponent)].join(':');
}

/** The HTTPS URL of a `did:web` DID document (HTTP for localhost, so development works). */
export function didWebToUrl(did: string): string {
  if (!did.startsWith('did:web:')) throw new TypeError('Not a did:web identifier');
  const [hostPart, ...path] = did.slice('did:web:'.length).split('#')[0]!.split(':');
  if (!hostPart) throw new TypeError('did:web identifier has no host');
  const host = decodeURIComponent(hostPart);
  const scheme = isLocalHost(host) ? 'http' : 'https';
  const pathname = path.length
    ? `/${path.map(decodeURIComponent).join('/')}/did.json`
    : '/.well-known/did.json';
  return `${scheme}://${host}${pathname}`;
}

export interface DidKey {
  /** Fragment after `#`, e.g. `key-1`. */
  keyId: string;
  publicKey: Uint8Array;
  revoked?: string;
}

export function buildDidDocument(
  did: string,
  keys: DidKey[],
  extra: { alsoKnownAs?: string[]; website?: string } = {},
): DidDocument {
  const methods: VerificationMethod[] = keys.map((key) => ({
    id: `${did}#${key.keyId}`,
    type: 'Multikey',
    controller: did,
    publicKeyMultibase: publicKeyToMultibase(key.publicKey),
    ...(key.revoked ? { revoked: key.revoked } : {}),
  }));
  return {
    '@context': DID_CONTEXT,
    id: did,
    ...(extra.alsoKnownAs?.length ? { alsoKnownAs: extra.alsoKnownAs } : {}),
    verificationMethod: methods,
    // Revoked keys stay listed (so verifiers can explain the failure) but may no longer assert.
    assertionMethod: methods.filter((method) => !method.revoked).map((method) => method.id),
    ...(extra.website
      ? { service: [{ id: `${did}#website`, type: 'LinkedDomains', serviceEndpoint: extra.website }] }
      : {}),
  };
}

/** The DID part of a verification method id (`did:web:x#key-1` gives `did:web:x`). */
export function controllerOf(verificationMethod: string): string {
  return verificationMethod.split('#')[0]!;
}

export type KeyResolution =
  | { ok: true; publicKey: Uint8Array }
  | { ok: false; reason: 'not-found' | 'revoked' | 'not-authorized' | 'unsupported' };

/** Finds `verificationMethod` in a DID document and checks it may sign credentials (assertionMethod). */
export function resolveAssertionKey(document: unknown, verificationMethod: string): KeyResolution {
  if (!isJsonObject(document)) return { ok: false, reason: 'not-found' };
  const did = typeof document.id === 'string' ? document.id : '';
  const absolute = (id: string) => (id.startsWith('#') ? `${did}${id}` : id);
  const methods = Array.isArray(document.verificationMethod) ? document.verificationMethod : [];
  const method = methods.find(
    (entry) =>
      isJsonObject(entry) && typeof entry.id === 'string' && absolute(entry.id) === verificationMethod,
  );
  if (!method || !isJsonObject(method)) return { ok: false, reason: 'not-found' };
  if (typeof method.revoked === 'string') return { ok: false, reason: 'revoked' };
  const assertion = Array.isArray(document.assertionMethod) ? document.assertionMethod : [];
  const authorized = assertion.some(
    (entry) =>
      (typeof entry === 'string' && absolute(entry) === verificationMethod) ||
      (isJsonObject(entry) && entry.id === verificationMethod),
  );
  if (!authorized) return { ok: false, reason: 'not-authorized' };
  if (typeof method.publicKeyMultibase !== 'string') return { ok: false, reason: 'unsupported' };
  try {
    return { ok: true, publicKey: publicKeyFromMultibase(method.publicKeyMultibase) };
  } catch {
    return { ok: false, reason: 'unsupported' };
  }
}

/** Resolves a `did:key` locally: the key is the identifier. */
export function resolveDidKey(did: string): DidDocument | null {
  const multibase = did.slice('did:key:'.length);
  try {
    publicKeyFromMultibase(multibase);
  } catch {
    return null;
  }
  const id = `${did}#${multibase}`;
  return {
    '@context': DID_CONTEXT,
    id: did,
    verificationMethod: [{ id, type: 'Multikey', controller: did, publicKeyMultibase: multibase }],
    assertionMethod: [id],
  };
}
