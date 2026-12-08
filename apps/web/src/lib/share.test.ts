import { generateVerificationCode } from '@credseal/core';
import { describe, expect, it } from 'vitest';
import { codeFromScan, linkedInUrl, safeFileName } from './share';

describe('codeFromScan', () => {
  it('reads codes from verification links and bare codes', () => {
    const code = generateVerificationCode();
    expect(codeFromScan(`https://certs.example.edu/v/${code}?via=qr`)).toBe(code);
    expect(codeFromScan(code.toLowerCase())).toBe(code);
    expect(codeFromScan('https://evil.example/login')).toBeNull();
  });
});

describe('linkedInUrl', () => {
  it('pre-fills the certification form', () => {
    const url = new URL(
      linkedInUrl({
        name: 'Certified Cloud Practitioner',
        organization: 'Apex Cloud Academy',
        issued: '2026-10-05T00:00:00Z',
        expires: '2028-10-05T00:00:00Z',
        url: 'https://x/v/ABC',
        id: 'ABC',
      }),
    );
    expect(url.searchParams.get('issueMonth')).toBe('10');
    expect(url.searchParams.get('expirationYear')).toBe('2028');
    expect(url.searchParams.get('organizationName')).toBe('Apex Cloud Academy');
  });
});

describe('safeFileName', () => {
  it('keeps letters from any script', () => {
    expect(safeFileName('আয়েশা সিদ্দিকা / BSc')).toBe('আয়েশা-সিদ্দিকা-BSc');
  });
});
