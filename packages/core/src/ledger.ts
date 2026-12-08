import { canonicalHash } from './hash.js';

/**
 * The transparency ledger: an append-only, hash-chained log of every issuance, revocation and
 * key change. Each entry commits to the one before it, so editing or deleting any past entry
 * (or back-dating a certificate) breaks every hash after it, and anyone can check the chain.
 */
export const GENESIS_HASH = '0'.repeat(64);

export interface LedgerEntryBody {
  seq: number;
  type: string;
  /** What the entry is about: a credential code, key id or issuer DID. */
  subject: string;
  issuer: string;
  /** SHA-256 of the canonical payload (for example the signed credential). */
  payloadHash: string;
  createdAt: string;
  prevHash: string;
}

export function ledgerEntryHash(body: LedgerEntryBody): string {
  return canonicalHash({
    seq: body.seq,
    type: body.type,
    subject: body.subject,
    issuer: body.issuer,
    payloadHash: body.payloadHash,
    createdAt: body.createdAt,
    prevHash: body.prevHash,
  });
}

/** Checks a contiguous run of entries. Pass the hash before the first entry when it is not seq 1. */
export function verifyLedgerChain(
  entries: (LedgerEntryBody & { hash: string })[],
  previousHash = GENESIS_HASH,
): { ok: true } | { ok: false; brokenAt: number; reason: 'link' | 'hash' | 'sequence' } {
  let prev = previousHash;
  let expectedSeq = entries[0]?.seq ?? 1;
  for (const entry of entries) {
    if (entry.seq !== expectedSeq) return { ok: false, brokenAt: entry.seq, reason: 'sequence' };
    if (entry.prevHash !== prev) return { ok: false, brokenAt: entry.seq, reason: 'link' };
    if (ledgerEntryHash(entry) !== entry.hash) return { ok: false, brokenAt: entry.seq, reason: 'hash' };
    prev = entry.hash;
    expectedSeq++;
  }
  return { ok: true };
}
