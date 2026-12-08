import type { JsonObject, VerificationReport } from '@credseal/core';

export type UserRole = 'admin' | 'issuer' | 'viewer';
export type OrgStatus = 'pending' | 'verified' | 'suspended';
export type OrgKind =
  'platform' | 'university' | 'college' | 'training_center' | 'certification_body' | 'employer' | 'other';

export interface Organization {
  id: string;
  slug: string;
  did: string;
  name: string;
  kind: OrgKind;
  status: OrgStatus;
  website: string | null;
  contactEmail: string | null;
  country: string | null;
  accreditation: string | null;
  registrationNumber: string | null;
  description: string | null;
  hasLogo: boolean;
  logoUrl: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface Session {
  token: string;
  user: User;
  organization: Organization;
  platform: boolean;
}

export interface CertificateDesign {
  layout: 'classic' | 'modern' | 'minimal';
  accent: string;
  signatories: { name: string; title: string }[];
  footer?: string;
}

export interface Template {
  id: string;
  name: string;
  achievementType: string;
  description: string;
  criteria: string | null;
  fieldOfStudy: string | null;
  credits: number | null;
  validityMonths: number | null;
  design: CertificateDesign;
  archived: boolean;
  credentialsIssued: number;
  createdAt: string;
  updatedAt: string;
}

export type CredentialStatus = 'active' | 'revoked' | 'expired';

export interface Credential {
  id: string;
  code: string;
  formattedCode: string;
  verifyUrl: string;
  recipientName: string;
  recipientEmail: string | null;
  learnerId: string | null;
  grade: string | null;
  completedOn: string | null;
  validFrom: string;
  validUntil: string | null;
  status: CredentialStatus;
  revokedAt: string | null;
  revocationReason: string | null;
  revocationNote: string | null;
  template: { id: string; name: string; achievementType: string };
  batch: { id: string; name: string } | null;
  issuedBy: string | null;
  verifications: number;
  lastVerifiedAt: string | null;
  createdAt: string;
}

export interface LedgerEntry {
  seq: number;
  type: string;
  subject: string;
  issuer: string;
  payloadHash: string;
  createdAt: string;
  prevHash: string;
  hash: string;
}

export interface CredentialDetail extends Credential {
  document: JsonObject;
  ledger: LedgerEntry[];
  events: { method: string; verdict: string; createdAt: string }[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CodeVerification {
  code: string;
  credential: JsonObject;
  report: VerificationReport;
  design: CertificateDesign;
  issuer: { slug: string; name: string; logoUrl: string | null };
  revocation: { revokedAt: string; reason: string | null } | null;
  ledger: LedgerEntry[];
}

export interface Dashboard {
  totals: {
    issued: number;
    active: number;
    revoked: number;
    expired: number;
    verifications: number;
    verifications30d: number;
    templates: number;
  };
  daily: { day: string; issued: number; verifications: number }[];
  verdicts: Record<string, number>;
  methods: Record<string, number>;
  topTemplates: { id: string; name: string; issued: number; verifications: number }[];
  recent: Credential[];
}

export interface SigningKey {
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

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdBy: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface Batch {
  id: string;
  name: string;
  source: string;
  count: number;
  revoked: number;
  template: { id: string; name: string };
  createdBy: string | null;
  createdAt: string;
}

export interface ActivityEntry {
  id: number;
  action: string;
  target: string | null;
  details: unknown;
  userName: string | null;
  createdAt: string;
}

export interface DirectoryIssuer {
  slug: string;
  did: string;
  name: string;
  kind: OrgKind;
  country: string | null;
  website: string | null;
  accreditation: string | null;
  logoUrl: string | null;
  credentialsIssued: number;
  verifiedSince: string | null;
}

export interface ReviewOrganization extends Organization {
  credentialsIssued: number;
  members: number;
}
