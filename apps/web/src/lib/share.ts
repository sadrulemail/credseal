import { normalizeCode } from '@credseal/core';

/** Pulls a verification code out of whatever a QR code holds: a CredSeal link or the bare code. */
export function codeFromScan(text: string): string | null {
  const match = /\/v\/([0-9A-Za-z-]+)/.exec(text);
  return normalizeCode(match ? match[1]! : text);
}

/** LinkedIn's "Add licence or certification" link, pre-filled. */
export function linkedInUrl(input: {
  name: string;
  organization: string;
  issued: string;
  expires?: string | null;
  url: string;
  id: string;
}): string {
  const issued = new Date(input.issued);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: input.name,
    organizationName: input.organization,
    issueYear: String(issued.getUTCFullYear()),
    issueMonth: String(issued.getUTCMonth() + 1),
    certUrl: input.url,
    certId: input.id,
  });
  if (input.expires) {
    const expires = new Date(input.expires);
    params.set('expirationYear', String(expires.getUTCFullYear()));
    params.set('expirationMonth', String(expires.getUTCMonth() + 1));
  }
  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}

/** A file name that is safe on every OS. */
export function safeFileName(text: string): string {
  return (
    text
      .normalize('NFC')
      .replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || 'credential'
  );
}
