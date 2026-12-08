import { describe, expect, it } from 'vitest';
import { parseDate, parseRecipientsCsv, SAMPLE_CSV } from './csv-import';

describe('parseDate', () => {
  it('reads ISO and day-first dates', () => {
    expect(parseDate('2026-06-30')).toBe('2026-06-30');
    expect(parseDate('30/06/2026')).toBe('2026-06-30');
    expect(parseDate('1.7.2026')).toBe('2026-07-01');
  });

  it('rejects impossible dates', () => {
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('31/04/2026')).toBeNull();
    expect(parseDate('tomorrow')).toBeNull();
  });
});

describe('parseRecipientsCsv', () => {
  it('maps common header spellings', () => {
    const { rows, missing } = parseRecipientsCsv(SAMPLE_CSV);
    expect(missing).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[1]!.recipient).toEqual({
      name: 'Daniel Okafor',
      email: 'daniel@example.com',
      learnerId: 'NBU-2022-0057',
      grade: 'CGPA 3.55 / 4.00',
      completedOn: '2026-06-30',
      validUntil: null,
    });
  });

  it('reports row problems with their line numbers', () => {
    const { rows } = parseRecipientsCsv(
      'Student Name,Email Address,Graduation Date\n,bad,2026-13-01\nOk,ok@x.io,\n',
    );
    expect(rows[0]).toMatchObject({ line: 2 });
    expect(rows[0]!.errors).toEqual([
      'Name is missing',
      '"bad" is not an e-mail address',
      '"2026-13-01" is not a date',
    ]);
    expect(rows[1]!.errors).toEqual([]);
  });

  it('requires a name column', () => {
    expect(parseRecipientsCsv('email\na@b.co\n').missing).toEqual(['name']);
  });
});
