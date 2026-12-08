import {
  didWebToUrl,
  formatCode,
  isJsonObject,
  normalizeCode,
  verifyCredential,
  type JsonObject,
  type VerificationReport,
  type VerifierDependencies,
} from '@credseal/core';
import type { VerificationMethod } from '../domain.js';
import { AppError } from '../lib/errors.js';
import { getJson } from '../lib/outbound.js';
import type { CredentialService } from './credentials.js';
import type { SigningKeyService } from './keys.js';
import type { Ledger, LedgerEntry } from './ledger.js';
import type { OrganizationService } from './organizations.js';
import type { StatusListService } from './status-lists.js';
import type { Context } from './util.js';

export interface CodeVerification {
  code: string;
  credential: JsonObject;
  report: VerificationReport;
  design: unknown;
  issuer: { slug: string; name: string; logoUrl: string | null };
  revocation: { revokedAt: string; reason: string | null } | null;
  ledger: LedgerEntry[];
}

/**
 * Verification for everyone: employers, admissions offices, anyone holding a certificate. It runs
 * the same `verifyCredential` engine the browser runs, resolving this platform's own issuers and
 * status lists from the database and anyone else's over HTTPS (SSRF-guarded).
 */
export class VerificationService {
  constructor(
    private readonly ctx: Context,
    private readonly organizations: OrganizationService,
    private readonly keys: SigningKeyService,
    private readonly statusLists: StatusListService,
    private readonly credentials: CredentialService,
    private readonly ledger: Ledger,
  ) {}

  private outbound(maxBytes: number) {
    return { timeoutMs: 5000, maxBytes, allowPrivateNetworks: this.ctx.config.outboundAllowPrivateNetworks };
  }

  dependencies(): VerifierDependencies {
    const statusPrefix = `${this.ctx.config.publicUrl}/v1/status-lists/`;
    return {
      resolveDid: async (did) => {
        const slug = this.organizations.localSlug(did);
        if (slug) {
          const org = await this.organizations.bySlug(slug).catch(() => null);
          return org ? this.keys.didDocument(org) : null;
        }
        if (!did.startsWith('did:web:')) return null;
        return getJson(didWebToUrl(did), this.outbound(256 * 1024));
      },
      fetchStatusList: async (url) => {
        if (url.startsWith(statusPrefix)) {
          const [slug, seq] = url.slice(statusPrefix.length).split('/');
          if (!slug || !/^\d+$/.test(seq ?? '')) return null;
          return this.statusLists.publicList(slug, Number(seq)).catch(() => null);
        }
        return getJson(url, this.outbound(1024 * 1024));
      },
      issuerTrust: (did) => this.organizations.trustByDid(did),
    };
  }

  async verifyCode(input: string, method: VerificationMethod): Promise<CodeVerification> {
    const code = normalizeCode(input);
    if (!code) {
      throw new AppError(
        400,
        'INVALID_CODE',
        'This is not a valid verification code. Check it for typos: codes look like 7K2M-9QXD-4TPA.',
      );
    }
    const record = await this.credentials.publicRecord(code);
    if (!record) {
      throw new AppError(404, 'CREDENTIAL_NOT_FOUND', 'No credential has this verification code.');
    }
    const report = await verifyCredential(record.document, this.dependencies());
    await this.record(record.id, record.orgId, method, report.verdict);
    return {
      code: formatCode(code),
      credential: record.document,
      report,
      design: record.design,
      issuer: record.issuer,
      revocation: record.revocation,
      ledger: await this.ledger.forSubject(code),
    };
  }

  /** Verifies a credential someone presents (a downloaded file or an API payload). */
  async verifyPresented(document: unknown, method: VerificationMethod): Promise<VerificationReport> {
    const report = await verifyCredential(document, this.dependencies());
    const prefix = `${this.ctx.config.publicUrl}/v/`;
    if (isJsonObject(document) && typeof document.id === 'string' && document.id.startsWith(prefix)) {
      const code = normalizeCode(document.id.slice(prefix.length));
      const record = code ? await this.credentials.publicRecord(code) : null;
      if (record) await this.record(record.id, record.orgId, method, report.verdict);
    }
    return report;
  }

  private async record(credentialId: string, orgId: string, method: VerificationMethod, verdict: string) {
    await this.ctx.db.query(
      'INSERT INTO verification_events (credential_id, org_id, method, verdict) VALUES ($1, $2, $3, $4)',
      [credentialId, orgId, method, verdict],
    );
  }
}
