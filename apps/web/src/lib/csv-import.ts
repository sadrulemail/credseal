import { csvToRecords, headerKey } from '@credseal/core';

export interface RecipientRow {
  name: string;
  email: string | null;
  learnerId: string | null;
  grade: string | null;
  completedOn: string | null;
  validUntil: string | null;
}

export interface ParsedRow {
  line: number;
  recipient: RecipientRow;
  errors: string[];
}

/** Accepted column names for each field (compared loosely: case, spaces and punctuation ignored). */
export const COLUMNS: Record<keyof RecipientRow, string[]> = {
  name: ['name', 'fullname', 'recipientname', 'recipient', 'studentname', 'learnername'],
  email: ['email', 'emailaddress', 'recipientemail', 'mail'],
  learnerId: ['learnerid', 'studentid', 'id', 'registrationnumber', 'regno', 'rollnumber', 'candidateid'],
  grade: ['grade', 'result', 'cgpa', 'gpa', 'score', 'classification'],
  completedOn: ['completedon', 'completiondate', 'completed', 'graduationdate', 'date'],
  validUntil: ['validuntil', 'expires', 'expirydate', 'expirationdate', 'expiry'],
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Accepts `YYYY-MM-DD`, `DD/MM/YYYY` and `DD.MM.YYYY`; returns `YYYY-MM-DD` or null. */
export function parseDate(value: string): string | null {
  const text = value.trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  let year: number, month: number, day: number;
  if (match) {
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    match = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text);
    if (!match) return null;
    [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return null;
  return date.toISOString().slice(0, 10);
}

export function parseRecipientsCsv(text: string): {
  headers: string[];
  missing: string[];
  rows: ParsedRow[];
} {
  const { headers, records } = csvToRecords(text);
  const keys = new Set(headers.map(headerKey));
  const column = (field: keyof RecipientRow) => COLUMNS[field].find((name) => keys.has(name)) ?? null;
  const mapping = Object.fromEntries(
    (Object.keys(COLUMNS) as (keyof RecipientRow)[]).map((field) => [field, column(field)]),
  ) as Record<keyof RecipientRow, string | null>;
  const missing = mapping.name ? [] : ['name'];
  const rows = records.map((record, index): ParsedRow => {
    const read = (field: keyof RecipientRow) => {
      const key = mapping[field];
      return key ? (record[key] ?? '').trim() : '';
    };
    const errors: string[] = [];
    const name = read('name');
    if (!name) errors.push('Name is missing');
    if (name.length > 160) errors.push('Name is longer than 160 characters');
    const email = read('email');
    if (email && !EMAIL.test(email)) errors.push(`"${email}" is not an e-mail address`);
    const dates = { completedOn: read('completedOn'), validUntil: read('validUntil') };
    const parsed = {
      completedOn: dates.completedOn ? parseDate(dates.completedOn) : null,
      validUntil: dates.validUntil ? parseDate(dates.validUntil) : null,
    };
    if (dates.completedOn && !parsed.completedOn) errors.push(`"${dates.completedOn}" is not a date`);
    if (dates.validUntil && !parsed.validUntil) errors.push(`"${dates.validUntil}" is not a date`);
    return {
      line: index + 2,
      recipient: {
        name,
        email: email || null,
        learnerId: read('learnerId') || null,
        grade: read('grade') || null,
        completedOn: parsed.completedOn,
        validUntil: parsed.validUntil,
      },
      errors,
    };
  });
  return { headers, missing, rows };
}

export const SAMPLE_CSV =
  'name,email,learner_id,grade,completed_on\n' +
  'Ayesha Rahman,ayesha@example.com,NBU-2022-0042,CGPA 3.91 / 4.00,2026-06-30\n' +
  'Daniel Okafor,daniel@example.com,NBU-2022-0057,CGPA 3.55 / 4.00,30/06/2026\n';
