import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { canonicalize } from './canonical.js';
import { toHex } from './encoding.js';

export function sha256Bytes(data: Uint8Array | string): Uint8Array {
  return sha256(typeof data === 'string' ? utf8ToBytes(data) : data);
}

export function sha256Hex(data: Uint8Array | string): string {
  return toHex(sha256Bytes(data));
}

/** SHA-256 of the JCS canonical form: the same value hashes the same everywhere. */
export function canonicalHash(value: unknown): string {
  return sha256Hex(canonicalize(value));
}
