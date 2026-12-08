import type { JsonObject } from './canonical.js';
import { fromBase64Url, toMultibase64Url } from './encoding.js';

/** Minimum bitstring length from W3C Bitstring Status List v1.0 (16 KiB): herd privacy for holders. */
export const STATUS_LIST_LENGTH = 131_072;

export type StatusPurpose = 'revocation' | 'suspension';

export function createStatusBits(length = STATUS_LIST_LENGTH): Uint8Array {
  if (length % 8 !== 0) throw new RangeError('Status list length must be a multiple of 8');
  return new Uint8Array(length / 8);
}

/** Index 0 is the left-most bit of the first byte, as the specification requires. */
export function getStatusBit(bits: Uint8Array, index: number): boolean {
  if (!Number.isInteger(index) || index < 0 || index >= bits.length * 8) {
    throw new RangeError('Status list index out of range');
  }
  return ((bits[index >> 3]! >> (7 - (index & 7))) & 1) === 1;
}

export function setStatusBit(bits: Uint8Array, index: number, value: boolean): void {
  if (!Number.isInteger(index) || index < 0 || index >= bits.length * 8) {
    throw new RangeError('Status list index out of range');
  }
  const mask = 1 << (7 - (index & 7));
  bits[index >> 3] = value ? bits[index >> 3]! | mask : bits[index >> 3]! & ~mask;
}

async function pipe(
  data: Uint8Array,
  transform: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** GZIP, then multibase base64url (`u…`): the `encodedList` value. Works in browsers and Node. */
export async function encodeStatusList(bits: Uint8Array): Promise<string> {
  return toMultibase64Url(await pipe(bits, new CompressionStream('gzip')));
}

export async function decodeStatusList(encodedList: string): Promise<Uint8Array> {
  // Multibase `u` prefix; older StatusList2021 lists used plain base64url, which starts "H4sI" (GZIP).
  const raw = encodedList.startsWith('uH4sI') ? encodedList.slice(1) : encodedList;
  return pipe(fromBase64Url(raw), new DecompressionStream('gzip'));
}

export function statusListCredential(input: {
  id: string;
  issuer: string;
  purpose: StatusPurpose;
  encodedList: string;
  validFrom: string;
}): JsonObject {
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2'],
    id: input.id,
    type: ['VerifiableCredential', 'BitstringStatusListCredential'],
    issuer: input.issuer,
    validFrom: input.validFrom,
    credentialSubject: {
      id: `${input.id}#list`,
      type: 'BitstringStatusList',
      statusPurpose: input.purpose,
      encodedList: input.encodedList,
    },
  };
}

export function statusListEntry(input: {
  listUrl: string;
  index: number;
  purpose: StatusPurpose;
}): JsonObject {
  return {
    id: `${input.listUrl}#${input.index}`,
    type: 'BitstringStatusListEntry',
    statusPurpose: input.purpose,
    statusListIndex: String(input.index),
    statusListCredential: input.listUrl,
  };
}
