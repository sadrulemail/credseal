import { ed25519 } from '@noble/curves/ed25519.js';
import { fromMultibase58, toMultibase58 } from './encoding.js';
import { sha256Hex } from './hash.js';

/** Multicodec prefixes (varint encoded) of Ed25519 keys inside a Multikey value. */
const ED25519_PUB = Uint8Array.of(0xed, 0x01);
const ED25519_PRIV = Uint8Array.of(0x80, 0x26);

export interface Ed25519KeyPair {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

export function generateKeyPair(): Ed25519KeyPair {
  const { secretKey, publicKey } = ed25519.keygen();
  return { secretKey, publicKey };
}

export function publicKeyFromSecret(secretKey: Uint8Array): Uint8Array {
  return ed25519.getPublicKey(secretKey);
}

function withPrefix(prefix: Uint8Array, key: Uint8Array): Uint8Array {
  const out = new Uint8Array(prefix.length + key.length);
  out.set(prefix, 0);
  out.set(key, prefix.length);
  return out;
}

function stripPrefix(prefix: Uint8Array, bytes: Uint8Array, what: string): Uint8Array {
  if (bytes.length !== prefix.length + 32 || bytes[0] !== prefix[0] || bytes[1] !== prefix[1]) {
    throw new TypeError(`Not an Ed25519 ${what} Multikey`);
  }
  return bytes.slice(prefix.length);
}

/** W3C Multikey `publicKeyMultibase` of an Ed25519 public key: `z6Mk…`. */
export function publicKeyToMultibase(publicKey: Uint8Array): string {
  return toMultibase58(withPrefix(ED25519_PUB, publicKey));
}

export function publicKeyFromMultibase(value: string): Uint8Array {
  return stripPrefix(ED25519_PUB, fromMultibase58(value), 'public');
}

/** W3C Multikey `secretKeyMultibase` of an Ed25519 secret key: `z3u2…`. */
export function secretKeyToMultibase(secretKey: Uint8Array): string {
  return toMultibase58(withPrefix(ED25519_PRIV, secretKey));
}

export function secretKeyFromMultibase(value: string): Uint8Array {
  return stripPrefix(ED25519_PRIV, fromMultibase58(value), 'secret');
}

/** `did:key` of an Ed25519 public key, and the id of its single verification method. */
export function didKeyFromPublicKey(publicKey: Uint8Array): { did: string; verificationMethod: string } {
  const multibase = publicKeyToMultibase(publicKey);
  return { did: `did:key:${multibase}`, verificationMethod: `did:key:${multibase}#${multibase}` };
}

/** Short, human-comparable fingerprint of a public key, e.g. `3F9A-01C2-77DE-B410`. */
export function keyFingerprint(publicKey: Uint8Array): string {
  return sha256Hex(publicKey).slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-');
}

export function ed25519Sign(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
  return ed25519.sign(message, secretKey);
}

export function ed25519Verify(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array): boolean {
  try {
    return ed25519.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}
