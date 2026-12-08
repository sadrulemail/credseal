export const USER_ROLES = ['admin', 'issuer', 'viewer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ORG_KINDS = [
  'university',
  'college',
  'training_center',
  'certification_body',
  'employer',
  'other',
] as const;
export type OrgKind = (typeof ORG_KINDS)[number] | 'platform';

export type OrgStatus = 'pending' | 'verified' | 'suspended';

export const API_KEY_SCOPES = [
  'credentials:read',
  'credentials:issue',
  'credentials:revoke',
  'templates:read',
] as const;
export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const REVOCATION_REASONS = {
  issued_in_error: 'Issued in error',
  superseded: 'Replaced by a corrected credential',
  academic_misconduct: 'Academic or professional misconduct',
  requirements_not_met: 'Requirements were not met',
  other: 'Other',
} as const;
export type RevocationReason = keyof typeof REVOCATION_REASONS;

export const VERIFICATION_METHODS = ['qr', 'link', 'code', 'upload', 'api'] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];

/** Who is making a request: a signed-in person, or an API key acting for the person who created it. */
export interface Actor {
  userId: string;
  orgId: string;
  role: UserRole;
  /** Member of the platform operator's organisation (reviews issuers). */
  platform: boolean;
  apiKeyId?: string;
}

export interface CertificateDesign {
  layout: 'classic' | 'modern' | 'minimal';
  accent: string;
  signatories: { name: string; title: string }[];
  footer?: string;
}
