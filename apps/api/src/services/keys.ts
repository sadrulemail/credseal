import {
  buildDidDocument,
  canonicalHash,
  didWeb,
  fromHex,
  generateKeyPair,
  keyFingerprint,
  publicKeyFromMultibase,
  publicKeyToMultibase,
  signDocument,
  toHex,
  type DidDocument,
  type JsonObject,
} from '@credseal/core';
import { randomUUID } from 'node:crypto';
import type { Queryable } from '../db/client.js';
import type { Actor } from '../domain.js';
import { badRequest, notFound } from '../lib/errors.js';
import type { AuditLog } from './audit.js';
import type { Ledger } from './ledger.js';
import { iso, requireRole, type Context } from './util.js';

export interface ActiveKey {
  id: string;
  keyId: string;
  verificationMethod: string;
  secretKey: Uint8Array;
}

export interface SigningKeyView {
  id: string;
  keyId: string;
  verificationMethod: string;
  publicKeyMultibase: string;
  fingerprint: string;
  status: 'active' | 'retired' | 'revoked';
  createdAt: string;
  retiredAt: string | null;
  revokedAt: string | null;
  credentials: number;
}

/**
 * Issuers' Ed25519 signing keys. Secret keys are encrypted at rest with the platform master key
 * and never leave the API. Public keys are published in each issuer's `did:web` DID document.
 *
 * - rotate: the old key is retired (still valid for what it signed); new credentials use the new key
 * - revoke: for a compromised key, it can no longer sign anything, and what it signed fails
 *   verification unless re-signed (which `revoke` can do in the same step)
 */
export class SigningKeyService {
  constructor(
    private readonly ctx: Context,
    private readonly ledger: Ledger,
    private readonly audit: AuditLog,
  ) {}

  did(slug: string): string {
    return didWeb(this.ctx.config.publicUrl, ['issuers', slug]);
  }

  async create(tx: Queryable, org: { id: string; slug: string }): Promise<ActiveKey> {
    const { rows } = await tx.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM signing_keys WHERE org_id = $1',
      [org.id],
    );
    const keyId = `key-${(rows[0]?.n ?? 0) + 1}`;
    const pair = generateKeyPair();
    const id = randomUUID();
    const publicKeyMultibase = publicKeyToMultibase(pair.publicKey);
    await tx.query(
      `INSERT INTO signing_keys (id, org_id, key_id, public_key, secret_key_enc, status)
       VALUES ($1, $2, $3, $4, $5, 'active')`,
      [id, org.id, keyId, publicKeyMultibase, this.ctx.vault.encrypt(toHex(pair.secretKey))],
    );
    const verificationMethod = `${this.did(org.slug)}#${keyId}`;
    await this.ledger.append(tx, {
      type: 'key.created',
      subject: verificationMethod,
      issuer: this.did(org.slug),
      payloadHash: canonicalHash({ publicKeyMultibase }),
    });
    return { id, keyId, verificationMethod, secretKey: pair.secretKey };
  }

  /** The organisation's active key, decrypted, for signing inside `q`'s transaction. */
  async active(q: Queryable, org: { id: string; slug: string }): Promise<ActiveKey> {
    const { rows } = await q.query<Record<string, string>>(
      "SELECT id, key_id, secret_key_enc FROM signing_keys WHERE org_id = $1 AND status = 'active'",
      [org.id],
    );
    const row = rows[0];
    if (!row) return this.create(q, org);
    return {
      id: row.id!,
      keyId: row.key_id!,
      verificationMethod: `${this.did(org.slug)}#${row.key_id}`,
      secretKey: fromHex(this.ctx.vault.decrypt(row.secret_key_enc!)),
    };
  }

  async list(org: { id: string; slug: string }): Promise<SigningKeyView[]> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      `SELECT k.*, (SELECT count(*)::int FROM credentials c WHERE c.key_id = k.id) AS credentials
         FROM signing_keys k WHERE k.org_id = $1 ORDER BY k.created_at DESC`,
      [org.id],
    );
    return rows.map((row) => ({
      id: String(row.id),
      keyId: String(row.key_id),
      verificationMethod: `${this.did(org.slug)}#${row.key_id}`,
      publicKeyMultibase: String(row.public_key),
      fingerprint: keyFingerprint(publicKeyFromMultibase(String(row.public_key))),
      status: row.status as SigningKeyView['status'],
      createdAt: iso(row.created_at)!,
      retiredAt: iso(row.retired_at),
      revokedAt: iso(row.revoked_at),
      credentials: Number(row.credentials),
    }));
  }

  async didDocument(org: { id: string; slug: string; website: string | null }): Promise<DidDocument> {
    const { rows } = await this.ctx.db.query<Record<string, unknown>>(
      'SELECT key_id, public_key, status, revoked_at FROM signing_keys WHERE org_id = $1 ORDER BY created_at',
      [org.id],
    );
    return buildDidDocument(
      this.did(org.slug),
      rows.map((row) => ({
        keyId: String(row.key_id),
        publicKey: publicKeyFromMultibase(String(row.public_key)),
        ...(row.status === 'revoked' ? { revoked: iso(row.revoked_at)! } : {}),
      })),
      { website: org.website ?? undefined },
    );
  }

  async rotate(actor: Actor, org: { id: string; slug: string }): Promise<SigningKeyView[]> {
    requireRole(actor, 'admin');
    await this.ctx.db.transaction(async (tx) => {
      await tx.query(
        "UPDATE signing_keys SET status = 'retired', retired_at = now() WHERE org_id = $1 AND status = 'active'",
        [org.id],
      );
      const key = await this.create(tx, org);
      await this.audit.record(tx, actor, 'key.rotated', key.verificationMethod);
    });
    return this.list(org);
  }

  /**
   * Revokes a key. With `resign`, every credential it signed is signed again with the
   * (new) active key: same content and verification code, a fresh proof.
   */
  async revoke(
    actor: Actor,
    org: { id: string; slug: string },
    keyRowId: string,
    options: { resign: boolean; resignStatusLists: (tx: Queryable) => Promise<void> },
  ): Promise<{ resigned: number }> {
    requireRole(actor, 'admin');
    return this.ctx.db.transaction(async (tx) => {
      const { rows } = await tx.query<Record<string, string>>(
        'SELECT id, key_id, status FROM signing_keys WHERE id = $1 AND org_id = $2 FOR UPDATE',
        [keyRowId, org.id],
      );
      const key = rows[0];
      if (!key) throw notFound('Signing key');
      if (key.status === 'revoked') throw badRequest('This key is already revoked.');
      await tx.query("UPDATE signing_keys SET status = 'revoked', revoked_at = now() WHERE id = $1", [
        key.id,
      ]);
      const verificationMethod = `${this.did(org.slug)}#${key.key_id}`;
      await this.ledger.append(tx, {
        type: 'key.revoked',
        subject: verificationMethod,
        issuer: this.did(org.slug),
        payloadHash: canonicalHash({ verificationMethod, revokedAt: new Date().toISOString() }),
      });
      const active = await this.active(tx, org);
      let resigned = 0;
      if (options.resign) {
        const { rows: affected } = await tx.query<{ id: string; code: string; document: JsonObject }>(
          'SELECT id, code, document FROM credentials WHERE key_id = $1',
          [key.id],
        );
        for (const credential of affected) {
          const signed = signDocument(credential.document, active.secretKey, {
            verificationMethod: active.verificationMethod,
          });
          const contentHash = canonicalHash(signed);
          await tx.query(
            'UPDATE credentials SET document = $2::jsonb, content_hash = $3, key_id = $4 WHERE id = $1',
            [credential.id, JSON.stringify(signed), contentHash, active.id],
          );
          await this.ledger.append(tx, {
            type: 'credential.resigned',
            subject: credential.code,
            issuer: this.did(org.slug),
            payloadHash: contentHash,
          });
          resigned++;
        }
      }
      await options.resignStatusLists(tx);
      await this.audit.record(tx, actor, 'key.revoked', verificationMethod, { resigned });
      return { resigned };
    });
  }
}
