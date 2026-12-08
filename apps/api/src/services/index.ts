import type { Config } from '../config.js';
import type { Database } from '../db/client.js';
import { KeyVault } from '../lib/crypto.js';
import { ApiKeyService } from './api-keys.js';
import { AuditLog } from './audit.js';
import { CredentialService } from './credentials.js';
import { SigningKeyService } from './keys.js';
import { Ledger } from './ledger.js';
import { OrganizationService } from './organizations.js';
import { StatsService } from './stats.js';
import { StatusListService } from './status-lists.js';
import { TemplateService } from './templates.js';
import { UserService } from './users.js';
import type { Logger } from './util.js';
import { VerificationService } from './verification.js';

export type Services = ReturnType<typeof createServices>;

export function createServices({ config, db, log }: { config: Config; db: Database; log: Logger }) {
  const ctx = { config, db, vault: new KeyVault(config.keyEncryptionKey), log };
  const audit = new AuditLog(ctx);
  const ledger = new Ledger(ctx);
  const keys = new SigningKeyService(ctx, ledger, audit);
  const statusLists = new StatusListService(ctx, keys);
  const organizations = new OrganizationService(ctx, keys, ledger, audit);
  const users = new UserService(ctx, audit);
  const apiKeys = new ApiKeyService(ctx, audit);
  const templates = new TemplateService(ctx, audit);
  const credentials = new CredentialService(ctx, organizations, keys, statusLists, ledger, audit);
  const verification = new VerificationService(ctx, organizations, keys, statusLists, credentials, ledger);
  const stats = new StatsService(ctx, credentials);
  return {
    config,
    db,
    vault: ctx.vault,
    audit,
    ledger,
    keys,
    statusLists,
    organizations,
    users,
    apiKeys,
    templates,
    credentials,
    verification,
    stats,
  };
}
