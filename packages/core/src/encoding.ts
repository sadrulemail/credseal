import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

export function toHex(bytes: Uint8Array): string {
  return bytesToHex(bytes);
}

export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) throw new TypeError('Invalid hex string');
  return hexToBytes(hex.toLowerCase());
}

const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64URL_LOOKUP = new Map([...B64URL].map((char, index) => [char, index]));

/** RFC 4648 §5 base64url without padding. */
export function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!;
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const triple = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);
    out += B64URL[(triple >> 18) & 63]! + B64URL[(triple >> 12) & 63]!;
    if (b1 !== undefined) out += B64URL[(triple >> 6) & 63]!;
    if (b2 !== undefined) out += B64URL[triple & 63]!;
  }
  return out;
}

export function fromBase64Url(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  if (clean.length % 4 === 1) throw new TypeError('Invalid base64url string');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = B64URL_LOOKUP.get(char);
    if (value === undefined) throw new TypeError('Invalid base64url string');
    buffer = ((buffer << 6) | value) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(out);
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const B58_LOOKUP = new Map([...B58].map((char, index) => [char, index]));

/** Base58 with the Bitcoin alphabet ("base58btc"), as used by multibase `z` values. */
export function toBase58(bytes: Uint8Array): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits: number[] = [];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i]!;
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j]! << 8;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  return (
    '1'.repeat(zeros) +
    digits
      .reverse()
      .map((digit) => B58[digit])
      .join('')
  );
}

export function fromBase58(text: string): Uint8Array {
  let zeros = 0;
  while (text[zeros] === '1') zeros++;
  const bytes: number[] = [];
  for (let i = zeros; i < text.length; i++) {
    const value = B58_LOOKUP.get(text[i]!);
    if (value === undefined) throw new TypeError('Invalid base58 string');
    let carry = value;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j]! * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(zeros + bytes.length);
  out.set(bytes.reverse(), zeros);
  return out;
}

/** Multibase base58btc: `z` followed by base58btc. */
export function toMultibase58(bytes: Uint8Array): string {
  return `z${toBase58(bytes)}`;
}

export function fromMultibase58(value: string): Uint8Array {
  if (!value.startsWith('z')) throw new TypeError('Expected a base58btc multibase value (prefix "z")');
  return fromBase58(value.slice(1));
}

/** Multibase base64url (no padding): `u` followed by base64url. */
export function toMultibase64Url(bytes: Uint8Array): string {
  return `u${toBase64Url(bytes)}`;
}

export function fromMultibase64Url(value: string): Uint8Array {
  if (!value.startsWith('u')) throw new TypeError('Expected a base64url multibase value (prefix "u")');
  return fromBase64Url(value.slice(1));
}
