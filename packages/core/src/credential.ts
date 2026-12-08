import { isJsonObject, type JsonObject, type JsonValue } from './canonical.js';
import { sha256Hex } from './hash.js';

export const VC_CONTEXT_V2 = 'https://www.w3.org/ns/credentials/v2';
export const VC_CONTEXT_V1 = 'https://www.w3.org/2018/credentials/v1';
export const OB3_CONTEXT = 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json';
export const OB3_SCHEMA =
  'https://purl.imsglobal.org/spec/ob/v3p0/schema/json/ob_v3p0_achievementcredential_schema.json';

/** Open Badges 3.0 achievement types offered when designing a credential, with display labels. */
export const ACHIEVEMENT_TYPES = {
  BachelorDegree: "Bachelor's degree",
  MasterDegree: "Master's degree",
  DoctoralDegree: 'Doctoral degree',
  AssociateDegree: 'Associate degree',
  Diploma: 'Diploma',
  Certificate: 'Certificate',
  Certification: 'Professional certification',
  CertificateOfCompletion: 'Certificate of completion',
  Course: 'Course',
  MicroCredential: 'Micro-credential',
  License: 'License',
  Badge: 'Badge',
  Award: 'Award',
} as const;

export type AchievementType = keyof typeof ACHIEVEMENT_TYPES;

export function isAchievementType(value: string): value is AchievementType {
  return Object.hasOwn(ACHIEVEMENT_TYPES, value);
}

export interface CredentialInput {
  /** The credential's id: its public verification URL. */
  id: string;
  issuer: { id: string; name: string; url?: string; email?: string; image?: string };
  validFrom: string;
  validUntil?: string;
  recipient: { name: string; email?: string; learnerId?: string };
  /** Salt for the recipient's hashed e-mail address (Open Badges IdentityObject). */
  emailSalt?: string;
  achievement: {
    id: string;
    type: AchievementType;
    name: string;
    description: string;
    criteria?: string;
    fieldOfStudy?: string;
    creditsAvailable?: number;
  };
  grade?: string;
  /** Completion date, `YYYY-MM-DD`. */
  completedOn?: string;
  credentialStatus?: JsonObject;
}

/** Open Badges 3.0 identity hash: `sha256$` + hex(SHA-256(identity + salt)). */
export function identityHash(identity: string, salt: string): string {
  return `sha256$${sha256Hex(`${identity}${salt}`)}`;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Builds an unsigned W3C Verifiable Credential 2.0 that is also an Open Badges 3.0
 * `OpenBadgeCredential` (achievement credential). Sign it with `signDocument`.
 */
export function buildCredential(input: CredentialInput): JsonObject {
  const identifiers: JsonObject[] = [];
  if (input.recipient.email && input.emailSalt) {
    identifiers.push({
      type: 'IdentityObject',
      identityType: 'emailAddress',
      hashed: true,
      identityHash: identityHash(normalizeEmail(input.recipient.email), input.emailSalt),
      salt: input.emailSalt,
    });
  }
  if (input.recipient.learnerId) {
    identifiers.push({
      type: 'IdentityObject',
      identityType: 'studentId',
      hashed: false,
      identityHash: input.recipient.learnerId,
    });
  }

  const achievement: JsonObject = {
    id: input.achievement.id,
    type: ['Achievement'],
    achievementType: input.achievement.type,
    name: input.achievement.name,
    description: input.achievement.description,
    criteria: { narrative: input.achievement.criteria || input.achievement.description },
  };
  if (input.achievement.fieldOfStudy) achievement.fieldOfStudy = input.achievement.fieldOfStudy;
  if (input.achievement.creditsAvailable !== undefined) {
    achievement.creditsAvailable = input.achievement.creditsAvailable;
  }

  const subject: JsonObject = {
    type: ['AchievementSubject'],
    name: input.recipient.name,
    achievement,
  };
  if (identifiers.length) subject.identifier = identifiers;
  if (input.grade) subject.result = [{ type: ['Result'], value: input.grade }];
  if (input.completedOn) subject.activityEndDate = `${input.completedOn}T00:00:00Z`;

  const issuer: JsonObject = { id: input.issuer.id, type: ['Profile'], name: input.issuer.name };
  if (input.issuer.url) issuer.url = input.issuer.url;
  if (input.issuer.email) issuer.email = input.issuer.email;
  if (input.issuer.image) issuer.image = { id: input.issuer.image, type: 'Image' };

  const credential: JsonObject = {
    '@context': [VC_CONTEXT_V2, OB3_CONTEXT],
    id: input.id,
    type: ['VerifiableCredential', 'OpenBadgeCredential'],
    name: input.achievement.name,
    description: input.achievement.description,
    issuer,
    validFrom: input.validFrom,
  };
  if (input.validUntil) credential.validUntil = input.validUntil;
  credential.credentialSubject = subject;
  if (input.credentialStatus) credential.credentialStatus = input.credentialStatus;
  credential.credentialSchema = [{ id: OB3_SCHEMA, type: '1EdTechJsonSchemaValidator2019' }];
  return credential;
}

export interface CredentialSummary {
  id: string | null;
  title: string;
  description: string | null;
  types: string[];
  issuer: { id: string; name: string | null; url: string | null; image: string | null };
  recipient: { name: string | null; learnerId: string | null; hashedEmail: boolean };
  achievement: {
    type: string | null;
    name: string | null;
    description: string | null;
    criteria: string | null;
    fieldOfStudy: string | null;
  };
  grade: string | null;
  completedOn: string | null;
  validFrom: string | null;
  validUntil: string | null;
}

const str = (value: JsonValue | undefined): string | null =>
  typeof value === 'string' && value.trim() ? value : null;

const list = (value: JsonValue | undefined): JsonValue[] =>
  Array.isArray(value) ? value : value === undefined ? [] : [value];

/** Reads display fields from any VC 1.1/2.0 credential, tolerating missing or unusual shapes. */
export function summarizeCredential(credential: unknown): CredentialSummary | null {
  if (!isJsonObject(credential)) return null;
  const issuerValue = credential.issuer;
  const issuer = isJsonObject(issuerValue)
    ? {
        id: str(issuerValue.id) ?? '',
        name: str(issuerValue.name),
        url: str(issuerValue.url),
        image: isJsonObject(issuerValue.image) ? str(issuerValue.image.id) : str(issuerValue.image),
      }
    : { id: str(issuerValue) ?? '', name: null, url: null, image: null };
  const subject = list(credential.credentialSubject).find(isJsonObject) ?? {};
  const achievement = isJsonObject(subject.achievement) ? subject.achievement : {};
  const identifiers = list(subject.identifier).filter(isJsonObject);
  const learner = identifiers.find((entry) => entry.identityType === 'studentId' && entry.hashed === false);
  const result = list(subject.result).find(isJsonObject);
  const criteria = isJsonObject(achievement.criteria) ? str(achievement.criteria.narrative) : null;
  return {
    id: str(credential.id),
    title: str(credential.name) ?? str(achievement.name) ?? 'Verifiable credential',
    description: str(credential.description) ?? str(achievement.description),
    types: list(credential.type).filter((type): type is string => typeof type === 'string'),
    issuer,
    recipient: {
      name: str(subject.name),
      learnerId: learner ? str(learner.identityHash) : null,
      hashedEmail: identifiers.some((entry) => entry.identityType === 'emailAddress'),
    },
    achievement: {
      type: str(achievement.achievementType),
      name: str(achievement.name),
      description: str(achievement.description),
      criteria,
      fieldOfStudy: str(achievement.fieldOfStudy),
    },
    grade: result ? str(result.value) : null,
    completedOn: str(subject.activityEndDate)?.slice(0, 10) ?? null,
    validFrom: str(credential.validFrom) ?? str(credential.issuanceDate),
    validUntil: str(credential.validUntil) ?? str(credential.expirationDate),
  };
}

/** True when `email` is the recipient of a credential whose e-mail identifier is hashed. */
export function credentialMatchesEmail(credential: unknown, email: string): boolean {
  if (!isJsonObject(credential)) return false;
  const subject = list(credential.credentialSubject).find(isJsonObject) ?? {};
  return list(subject.identifier)
    .filter(isJsonObject)
    .some(
      (entry) =>
        entry.identityType === 'emailAddress' &&
        typeof entry.identityHash === 'string' &&
        typeof entry.salt === 'string' &&
        entry.identityHash === identityHash(normalizeEmail(email), entry.salt),
    );
}
