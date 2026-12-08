import { ACHIEVEMENT_TYPES, type AchievementType } from '@credseal/core';
import { z } from 'zod';

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` that is a real calendar date. */
export const date = z
  .string()
  .regex(isoDate, 'must be a date as YYYY-MM-DD')
  .refine(
    (value) =>
      !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(value).toISOString().startsWith(value),
    {
      message: 'is not a real date',
    },
  );

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullish();

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('must be an e-mail address'))
  .pipe(z.string().max(254));

export const password = z
  .string()
  .min(10, 'must be at least 10 characters')
  .max(200)
  .refine((value) => /[a-zA-Z]/.test(value) && /[^a-zA-Z]/.test(value), {
    message: 'must mix letters with numbers or symbols',
  });

export const url = z
  .string()
  .trim()
  .max(300)
  .refine((value) => /^https?:\/\/[^\s]+$/i.test(value), { message: 'must start with http:// or https://' });

export const achievementType = z.enum(
  Object.keys(ACHIEVEMENT_TYPES) as [AchievementType, ...AchievementType[]],
);

export const design = z.object({
  layout: z.enum(['classic', 'modern', 'minimal']),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be a hex colour such as #1d4ed8'),
  signatories: z
    .array(z.object({ name: z.string().trim().min(1).max(80), title: z.string().trim().min(1).max(80) }))
    .max(3),
  footer: z.string().trim().max(200).optional(),
});

export const templateBody = z.object({
  name: z.string().trim().min(2).max(160),
  achievementType,
  description: z.string().trim().min(2).max(2000),
  criteria: optionalText(4000),
  fieldOfStudy: optionalText(160),
  credits: z.number().min(0).max(1000).nullish(),
  validityMonths: z.number().int().min(1).max(600).nullish(),
  design,
});

export const recipient = z.object({
  name: z.string().trim().min(1, 'is required').max(160),
  email: z
    .string()
    .trim()
    .max(254)
    .transform((value) => value || null)
    .pipe(z.email('must be an e-mail address').nullable())
    .nullish(),
  learnerId: optionalText(80),
  grade: optionalText(80),
  completedOn: date.nullish(),
  validFrom: date.nullish(),
  validUntil: date.nullish(),
});

export const organizationProfile = z.object({
  name: z.string().trim().min(2).max(160),
  website: url.nullish(),
  contactEmail: email.nullish(),
  country: optionalText(80),
  accreditation: optionalText(200),
  registrationNumber: optionalText(80),
  description: optionalText(1000),
});

export const uuid = z.uuid();

export const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
};
