import { GENESIS_HASH, ledgerEntryHash, verifyLedgerChain, type LedgerEntryBody } from '@credseal/core';
import type { Queryable } from '../db/client.js';
import type { Context } from './util.js';

const LEDGER_LOCK_ID = 724_051_201;

export interface LedgerEntry extends LedgerEntryBody {
  hash: string;
}

function toEntry(row: Record<string, unknown>): LedgerEntry {
  return {
    seq: Number(row.seq),
    type: String(row.type),
    subject: String(row.subject),
    issuer: String(row.issuer),
    payloadHash: String(row.payload_hash),
    createdAt: String(row.created_at),
    prevHash: String(row.prev_hash),
    hash: String(row.hash),
  };
}

/**
 * The public transparency ledger (see `@credseal/core` ledger.ts). Appends run inside the
 * caller's transaction, so an issuance and its ledger entry are committed together or not at all.
 */
export class Ledger {
  constructor(private readonly ctx: Context) {}

  async append(
    tx: Queryable,
    entry: Pick<LedgerEntryBody, 'type' | 'subject' | 'issuer' | 'payloadHash'>,
  ): Promise<LedgerEntry> {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [LEDGER_LOCK_ID]);
    const { rows } = await tx.query<Record<string, unknown>>(
      'SELECT seq, hash FROM ledger ORDER BY seq DESC LIMIT 1',
    );
    const head = rows[0];
    const body: LedgerEntryBody = {
      ...entry,
      seq: head ? Number(head.seq) + 1 : 1,
      createdAt: new Date().toISOString(),
      prevHash: head ? String(head.hash) : GENESIS_HASH,
    };
    const hash = ledgerEntryHash(body);
    await tx.query(
      `INSERT INTO ledger (seq, type, subject, issuer, payload_hash, created_at, prev_hash, hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [body.seq, body.type, body.subject, body.issuer, body.payloadHash, body.createdAt, body.prevHash, hash],
    );
    return { ...body, hash };
  }

  async list(options: { before?: number; limit: number; issuer?: string }): Promise<LedgerEntry[]> {
    const params: unknown[] = [];
    const where: string[] = [];
    if (options.before) where.push(`seq < $${params.push(options.before)}`);
    if (options.issuer) where.push(`issuer = $${params.push(options.issuer)}`);
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT * FROM ledger ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY seq DESC LIMIT $${params.push(options.limit)}`,
      params,
    );
    return rows.map(toEntry);
  }

  async forSubject(subject: string): Promise<LedgerEntry[]> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      'SELECT * FROM ledger WHERE subject = $1 ORDER BY seq',
      [subject],
    );
    return rows.map(toEntry);
  }

  /** Re-computes every hash and link from the genesis entry. */
  async verify(): Promise<{ ok: boolean; length: number; head: string; brokenAt?: number; reason?: string }> {
    const pageSize = 5000;
    let previous = GENESIS_HASH;
    let after = 0;
    let length = 0;
    for (;;) {
      const { rows } = await this.ctx.db.query<Record<string, unknown>>(
        'SELECT * FROM ledger WHERE seq > $1 ORDER BY seq LIMIT $2',
        [after, pageSize],
      );
      const entries = rows.map(toEntry);
      if (!entries.length) break;
      if (entries[0]!.seq !== after + 1) {
        return { ok: false, length, head: previous, brokenAt: after + 1, reason: 'sequence' };
      }
      const result = verifyLedgerChain(entries, previous);
      if (!result.ok)
        return { ok: false, length, head: previous, brokenAt: result.brokenAt, reason: result.reason };
      previous = entries.at(-1)!.hash;
      after = entries.at(-1)!.seq;
      length += entries.length;
    }
    return { ok: true, length, head: previous };
  }
}
