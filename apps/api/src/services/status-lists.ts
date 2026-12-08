import {
  createStatusBits,
  encodeStatusList,
  isoSeconds,
  setStatusBit,
  signDocument,
  STATUS_LIST_LENGTH,
  statusListCredential,
  type JsonObject,
} from '@credseal/core';
import { randomInt, randomUUID } from 'node:crypto';
import type { Queryable } from '../db/client.js';
import { notFound } from '../lib/errors.js';
import type { SigningKeyService } from './keys.js';
import type { Context } from './util.js';

interface Org {
  id: string;
  slug: string;
}

export interface Allocation {
  listId: string;
  listUrl: string;
  index: number;
}

/** Fill lists to at most half, so a holder's index stays hidden among many unused ones. */
const MAX_FILL = STATUS_LIST_LENGTH / 2;

/**
 * W3C Bitstring Status List v1.0 revocation lists, one series per issuer. Every credential gets a
 * random, unique index; revoking sets its bit and re-signs the list. Verifiers download the whole
 * list, so the issuer never learns which credential someone checked.
 */
export class StatusListService {
  constructor(
    private readonly ctx: Context,
    private readonly keys: SigningKeyService,
  ) {}

  listUrl(slug: string, seq: number): string {
    return `${this.ctx.config.publicUrl}/v1/status-lists/${slug}/${seq}`;
  }

  /** Reserves `count` random indexes, opening new lists as needed. Call inside a transaction. */
  async allocate(tx: Queryable, org: Org, count: number): Promise<Allocation[]> {
    const allocations: Allocation[] = [];
    while (allocations.length < count) {
      const { rows } = await tx.query<{ id: string; seq: number; used: number; length: number }>(
        `SELECT id, seq, used, length FROM status_lists WHERE org_id = $1 AND purpose = 'revocation'
          ORDER BY seq DESC LIMIT 1 FOR UPDATE`,
        [org.id],
      );
      let list = rows[0];
      if (!list || list.used >= MAX_FILL) list = await this.open(tx, org, (list?.seq ?? 0) + 1);
      const { rows: taken } = await tx.query<{ status_index: number }>(
        'SELECT status_index FROM credentials WHERE status_list_id = $1',
        [list.id],
      );
      const used = new Set(taken.map((row) => row.status_index));
      const room = Math.min(count - allocations.length, MAX_FILL - list.used);
      const url = this.listUrl(org.slug, list.seq);
      for (let i = 0; i < room; i++) {
        let index: number;
        do index = randomInt(list.length);
        while (used.has(index));
        used.add(index);
        allocations.push({ listId: list.id, listUrl: url, index });
      }
      await tx.query('UPDATE status_lists SET used = used + $2 WHERE id = $1', [list.id, room]);
    }
    return allocations;
  }

  private async open(tx: Queryable, org: Org, seq: number) {
    const id = randomUUID();
    const bits = createStatusBits(STATUS_LIST_LENGTH);
    await tx.query(
      `INSERT INTO status_lists (id, org_id, seq, purpose, length, bits) VALUES ($1, $2, $3, 'revocation', $4, $5)`,
      [id, org.id, seq, STATUS_LIST_LENGTH, Buffer.from(bits)],
    );
    await this.sign(tx, org, id);
    return { id, seq, used: 0, length: STATUS_LIST_LENGTH };
  }

  async setRevoked(tx: Queryable, org: Org, listId: string, index: number): Promise<void> {
    const { rows } = await tx.query<{ bits: Uint8Array }>(
      'SELECT bits FROM status_lists WHERE id = $1 FOR UPDATE',
      [listId],
    );
    if (!rows[0]) throw notFound('Status list');
    const bits = new Uint8Array(rows[0].bits);
    setStatusBit(bits, index, true);
    await tx.query('UPDATE status_lists SET bits = $2, updated_at = now() WHERE id = $1', [
      listId,
      Buffer.from(bits),
    ]);
    await this.sign(tx, org, listId);
  }

  /** Builds and signs the list's status list credential with the issuer's active key. */
  async sign(tx: Queryable, org: Org, listId: string): Promise<void> {
    const { rows } = await tx.query<{ seq: number; purpose: 'revocation'; bits: Uint8Array }>(
      'SELECT seq, purpose, bits FROM status_lists WHERE id = $1',
      [listId],
    );
    const list = rows[0];
    if (!list) throw notFound('Status list');
    const key = await this.keys.active(tx, org);
    const unsigned = statusListCredential({
      id: this.listUrl(org.slug, list.seq),
      issuer: this.keys.did(org.slug),
      purpose: list.purpose,
      encodedList: await encodeStatusList(new Uint8Array(list.bits)),
      validFrom: isoSeconds(),
    });
    const signed = signDocument(unsigned, key.secretKey, { verificationMethod: key.verificationMethod });
    await tx.query('UPDATE status_lists SET credential = $2::jsonb WHERE id = $1', [
      listId,
      JSON.stringify(signed),
    ]);
  }

  /** Re-signs all of an organisation's lists (after its key was revoked). */
  async signAll(tx: Queryable, org: Org): Promise<void> {
    const { rows } = await tx.query<{ id: string }>('SELECT id FROM status_lists WHERE org_id = $1', [
      org.id,
    ]);
    for (const row of rows) await this.sign(tx, org, row.id);
  }

  async publicList(slug: string, seq: number): Promise<JsonObject> {
    const { rows } = await this.ctx.db.query<{ credential: JsonObject | null }>(
      `SELECT s.credential FROM status_lists s JOIN organizations o ON o.id = s.org_id
        WHERE o.slug = $1 AND s.seq = $2`,
      [slug, seq],
    );
    if (!rows[0]?.credential) throw notFound('Status list');
    return rows[0].credential;
  }
}
