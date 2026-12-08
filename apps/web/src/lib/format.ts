import { ACHIEVEMENT_TYPES } from '@credseal/core';
import type { OrgKind } from './types';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(value: string | null | undefined, style: 'long' | 'short' = 'long'): string {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return (style === 'long' ? dateFormat : shortDate).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return dateTime.format(new Date(value));
}

export function relativeTime(value: string): string {
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(value, 'short');
}

export function achievementLabel(type: string | null | undefined): string {
  if (!type) return 'Credential';
  return (ACHIEVEMENT_TYPES as Record<string, string>)[type] ?? type.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export const ORG_KIND_LABELS: Record<OrgKind, string> = {
  platform: 'Platform operator',
  university: 'University',
  college: 'College',
  training_center: 'Training centre',
  certification_body: 'Certification body',
  employer: 'Employer',
  other: 'Other',
};

export const REVOCATION_REASONS: Record<string, string> = {
  issued_in_error: 'Issued in error',
  superseded: 'Replaced by a corrected credential',
  academic_misconduct: 'Academic or professional misconduct',
  requirements_not_met: 'Requirements were not met',
  other: 'Other',
};

export const METHOD_LABELS: Record<string, string> = {
  qr: 'QR scan',
  link: 'Link',
  code: 'Code entry',
  upload: 'File upload',
  api: 'API',
};

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
}

export function shortHash(hash: string, length = 10): string {
  return `${hash.slice(0, length)}…`;
}

/** `YYYY-MM-DD` plus whole months, clamped to the last day of the target month. */
export function addMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}
