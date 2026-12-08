import type { Config } from '../config.js';
import type { Database } from '../db/client.js';
import type { UserRole } from '../domain.js';
import type { Actor } from '../domain.js';
import { forbidden } from '../lib/errors.js';
import type { KeyVault } from '../lib/crypto.js';

export interface Logger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

export interface Context {
  config: Config;
  db: Database;
  vault: KeyVault;
  log: Logger;
}

/** A timestamp column as an ISO string (drivers return Date objects). */
export function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}

export function requireRole(actor: Actor, ...roles: UserRole[]): void {
  if (!roles.includes(actor.role)) throw forbidden();
}

export function requirePlatform(actor: Actor): void {
  if (!actor.platform || actor.role !== 'admin') throw forbidden('Only platform administrators can do this.');
}

/** `YYYY-MM-DD` plus `months` calendar months, clamped to the month's last day. */
export function addMonths(date: Date, months: number): Date {
  const result = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  result.setUTCHours(date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds());
  return result;
}

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}
