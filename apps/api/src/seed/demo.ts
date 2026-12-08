import { randomUUID } from 'node:crypto';
import type { Database } from '../db/client.js';
import type { Actor } from '../domain.js';
import { hashPassword } from '../lib/crypto.js';
import type { Services } from '../services/index.js';
import type { RecipientInput } from '../services/credentials.js';
import type { Logger } from '../services/util.js';

/** Every demo account uses this password. Demo data is for local evaluation only. */
export const DEMO_PASSWORD = 'Demo-Password-2026';

export const DEMO_ACCOUNTS = [
  { email: 'admin@credseal.example', role: 'Platform administrator (reviews issuers)' },
  { email: 'registrar@northbridge.example', role: 'Northbridge University · administrator' },
  { email: 'officer@northbridge.example', role: 'Northbridge University · issuer' },
  { email: 'admin@apexcloud.example', role: 'Apex Cloud Academy · administrator' },
  { email: 'admin@meridian.example', role: 'Meridian Institute · awaiting verification' },
] as const;

export async function isDatabaseEmpty(db: Database): Promise<boolean> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM organizations');
  return (rows[0]?.n ?? 0) === 0;
}

/** Small deterministic PRNG (mulberry32), so the demo looks the same on every machine. */
function prng(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRADUATES = [
  ['Ayesha Rahman', 'CGPA 3.91 / 4.00'],
  ['Tanvir Hasan', 'CGPA 3.64 / 4.00'],
  ['Nusrat Jahan', 'CGPA 3.88 / 4.00'],
  ['Farhan Kabir', 'CGPA 3.42 / 4.00'],
  ['Sadia Islam', 'CGPA 3.97 / 4.00'],
  ['Rafiq Chowdhury', 'CGPA 3.25 / 4.00'],
  ['Priya Sharma', 'CGPA 3.71 / 4.00'],
  ['Daniel Okafor', 'CGPA 3.55 / 4.00'],
  ['Mei Lin', 'CGPA 3.83 / 4.00'],
  ['Omar Haddad', 'CGPA 3.38 / 4.00'],
  ['Hannah Schmidt', 'CGPA 3.69 / 4.00'],
  ['Arjun Mehta', 'CGPA 3.12 / 4.00'],
  ['Fatima Zahra', 'CGPA 3.94 / 4.00'],
  ['Kenji Tanaka', 'CGPA 3.47 / 4.00'],
  ['Emily Carter', 'CGPA 3.58 / 4.00'],
  ['Mahmudul Hoque', 'CGPA 3.76 / 4.00'],
  ['Grace Kim', 'CGPA 3.81 / 4.00'],
  ['Ethan Brooks', 'CGPA 3.33 / 4.00'],
  ['Sumaiya Akter', 'CGPA 3.62 / 4.00'],
  ['Lucas Moreau', 'CGPA 3.51 / 4.00'],
  ['Sofia García', 'CGPA 3.89 / 4.00'],
  ['Imran Hossain', 'CGPA 3.28 / 4.00'],
  ['আয়েশা সিদ্দিকা', 'CGPA 3.86 / 4.00'],
  ['Zara Ahmed', 'CGPA 3.74 / 4.00'],
] as const;

const PROFESSIONALS = [
  'Rahim Uddin',
  'Laila Karim',
  'Victor Mensah',
  'Anika Tabassum',
  'Chen Wei',
  'Olivia Bennett',
  'Shakil Ahmed',
  'Nadia Petrova',
  'Jamal Ibrahim',
  'Ritu Saha',
  'Marco Rossi',
  'Tahmina Begum',
  'Samuel Adeyemi',
  'Isabel Torres',
  'Kamrul Islam',
  'Yuki Sato',
] as const;

function email(name: string, domain: string): string {
  const ascii = name
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();
  const local = ascii ? ascii.toLowerCase().replace(/[^a-z]+/g, '.') : `graduate.${randomUUID().slice(0, 6)}`;
  return `${local}@${domain}`;
}

export async function seedDemoData(services: Services, log: Logger): Promise<void> {
  const { db } = services;
  const random = prng(20261208);
  // Dates are relative to today, so the demo looks current whenever it is loaded.
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // Platform operator: reviews and verifies issuers.
  const platformOrg = randomUUID();
  const platformUser = randomUUID();
  await db.query(
    `INSERT INTO organizations (id, slug, name, kind, status, website, contact_email)
     VALUES ($1, 'trust-office', 'CredSeal Trust Office', 'platform', 'verified', $2, 'admin@credseal.example')`,
    [platformOrg, services.config.publicUrl],
  );
  await db.query(
    `INSERT INTO users (id, org_id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5, 'admin')`,
    [platformUser, platformOrg, 'admin@credseal.example', 'Tanvir Hossain', passwordHash],
  );
  const platform: Actor = { userId: platformUser, orgId: platformOrg, role: 'admin', platform: true };

  const register = async (
    organization: Parameters<Services['organizations']['register']>[0]['organization'],
    admin: { name: string; email: string },
  ): Promise<Actor> => {
    const { organization: org, userId } = await services.organizations.register({
      organization,
      admin: { ...admin, password: DEMO_PASSWORD },
    });
    return { userId, orgId: org.id, role: 'admin', platform: false };
  };

  const northbridge = await register(
    {
      name: 'Northbridge University',
      slug: 'northbridge',
      kind: 'university',
      website: 'https://northbridge.example',
      country: 'Bangladesh',
      accreditation: 'University Grants Commission · Charter 1998/41',
      registrationNumber: 'UGC-PU-041',
      description:
        'A private research university in Dhaka with faculties of engineering, business and sciences.',
    },
    { name: 'Shirin Akhter', email: 'registrar@northbridge.example' },
  );
  const apex = await register(
    {
      name: 'Apex Cloud Academy',
      slug: 'apex-cloud',
      kind: 'training_center',
      website: 'https://apexcloud.example',
      country: 'Singapore',
      accreditation: 'SkillsFuture Approved Training Organisation',
      registrationNumber: 'ATO-2019-0277',
      description: 'Hands-on cloud, DevOps and security training for professionals.',
    },
    { name: 'Lim Wei Jie', email: 'admin@apexcloud.example' },
  );
  const meridian = await register(
    {
      name: 'Meridian Institute of Technology',
      slug: 'meridian',
      kind: 'college',
      website: 'https://meridian.example',
      country: 'Kenya',
      description: 'Diploma programmes in engineering and applied technology.',
    },
    { name: 'Grace Wanjiru', email: 'admin@meridian.example' },
  );
  const swiftcert = await register(
    {
      name: 'Swiftcert Online Academy',
      slug: 'swiftcert',
      kind: 'other',
      website: 'https://swiftcert.example',
      description: 'Online diplomas in seven days.',
    },
    { name: 'James Smith', email: 'admin@swiftcert.example' },
  );

  for (const actor of [northbridge, apex, swiftcert]) {
    await services.organizations.review(platform, actor.orgId, 'verified', 'Registration documents checked.');
  }
  void meridian;

  // Northbridge staff with known passwords.
  for (const member of [
    { name: 'Farzana Haque', email: 'officer@northbridge.example', role: 'issuer' as const },
    { name: 'External Auditor', email: 'auditor@northbridge.example', role: 'viewer' as const },
  ]) {
    const { member: created } = await services.users.invite(northbridge, member);
    await db.query('UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1', [
      created.id,
      passwordHash,
    ]);
  }

  const signatories = [
    { name: 'Prof. Anisur Rahman', title: 'Vice-Chancellor' },
    { name: 'Dr. Shirin Akhter', title: 'Registrar' },
  ];
  const bsc = await services.templates.create(northbridge, {
    name: 'Bachelor of Science in Computer Science and Engineering',
    achievementType: 'BachelorDegree',
    description: 'Four-year undergraduate degree (160 credits) accredited by the Institution of Engineers.',
    criteria:
      'Completed all 160 credit hours with a CGPA of at least 2.50 and a supervised capstone project.',
    fieldOfStudy: 'Computer Science and Engineering',
    credits: 160,
    validityMonths: null,
    design: {
      layout: 'classic',
      accent: '#1e3a8a',
      signatories,
      footer: 'Conferred at the 21st Convocation',
    },
  });
  const mba = await services.templates.create(northbridge, {
    name: 'Master of Business Administration',
    achievementType: 'MasterDegree',
    description: 'Two-year graduate degree in business administration, major in Finance.',
    criteria: 'Completed 60 credit hours and an industry thesis.',
    fieldOfStudy: 'Business Administration',
    credits: 60,
    validityMonths: null,
    design: { layout: 'classic', accent: '#7f1d1d', signatories },
  });
  const ccp = await services.templates.create(apex, {
    name: 'Certified Cloud Practitioner',
    achievementType: 'Certification',
    description: 'Validates foundational knowledge of cloud architecture, security, pricing and operations.',
    criteria: 'Passed the 90-minute proctored exam with a score of at least 700/1000.',
    fieldOfStudy: 'Cloud Computing',
    credits: null,
    validityMonths: 24,
    design: {
      layout: 'modern',
      accent: '#0f766e',
      signatories: [{ name: 'Lim Wei Jie', title: 'Head of Certification' }],
    },
  });
  const k8s = await services.templates.create(apex, {
    name: 'Kubernetes Fundamentals',
    achievementType: 'CertificateOfCompletion',
    description: 'A 24-hour instructor-led course on containers, pods, deployments and services.',
    criteria: 'Attended all sessions and completed the hands-on labs.',
    fieldOfStudy: 'DevOps',
    credits: null,
    validityMonths: null,
    design: {
      layout: 'minimal',
      accent: '#4338ca',
      signatories: [{ name: 'Lim Wei Jie', title: 'Head of Certification' }],
    },
  });
  const swift = await services.templates.create(swiftcert, {
    name: 'Advanced Diploma in Business Management',
    achievementType: 'Diploma',
    description: 'Online diploma.',
    criteria: null,
    fieldOfStudy: null,
    credits: null,
    validityMonths: null,
    design: { layout: 'modern', accent: '#b45309', signatories: [{ name: 'J. Smith', title: 'Director' }] },
  });

  const bscIssued = await services.credentials.issue(northbridge, {
    templateId: bsc.id,
    batchName: '21st Convocation · BSc CSE',
    source: 'csv',
    recipients: GRADUATES.map(([name, grade], i): RecipientInput => ({
      name,
      email: email(name, 'students.northbridge.example'),
      learnerId: `NBU-2022-${String(1001 + i * 7).padStart(4, '0')}`,
      grade,
      completedOn: daysAgo(160),
      validFrom: daysAgo(146),
    })),
  });
  const mbaIssued = await services.credentials.issue(northbridge, {
    templateId: mba.id,
    batchName: '21st Convocation · MBA',
    source: 'csv',
    recipients: PROFESSIONALS.slice(0, 8).map((name, i): RecipientInput => ({
      name,
      email: email(name, 'alumni.northbridge.example'),
      learnerId: `NBU-MBA-24-${String(201 + i * 3)}`,
      grade: ['CGPA 3.70 / 4.00', 'CGPA 3.55 / 4.00', 'CGPA 3.82 / 4.00', 'CGPA 3.40 / 4.00'][i % 4]!,
      completedOn: daysAgo(31),
      validFrom: daysAgo(19),
    })),
  });
  const ccpIssued = await services.credentials.issue(apex, {
    templateId: ccp.id,
    batchName: 'CCP exam cohort',
    source: 'api',
    recipients: PROFESSIONALS.map((name, i): RecipientInput => ({
      name,
      email: email(name, 'mail.example'),
      learnerId: `APX-${String(52000 + i * 13)}`,
      grade: `Score ${780 + ((i * 37) % 200)} / 1000`,
      completedOn: daysAgo(67),
      validFrom: daysAgo(64),
    })),
  });
  // Issued almost three years ago with a two-year validity: now expired.
  await services.credentials.issue(apex, {
    templateId: ccp.id,
    recipients: [
      {
        name: 'Rahim Uddin',
        email: 'rahim.uddin@mail.example',
        learnerId: 'APX-31877',
        grade: 'Score 812 / 1000',
        completedOn: daysAgo(1061),
        validFrom: daysAgo(1058),
      },
    ],
    source: 'single',
  });
  await services.credentials.issue(apex, {
    templateId: k8s.id,
    batchName: 'Kubernetes Fundamentals cohort',
    source: 'csv',
    recipients: PROFESSIONALS.slice(4, 14).map((name, i) => ({
      name,
      email: email(name, 'mail.example'),
      learnerId: `APX-K8S-${1100 + i}`,
      completedOn: daysAgo(17),
      validFrom: daysAgo(14),
    })),
  });
  const swiftIssued = await services.credentials.issue(swiftcert, {
    templateId: swift.id,
    source: 'single',
    recipients: [{ name: 'John Doe', email: 'john.doe@mail.example', validFrom: daysAgo(282) }],
  });

  await services.credentials.revoke(
    northbridge,
    mbaIssued.credentials[3]!.id,
    'issued_in_error',
    'Duplicate record.',
  );
  await services.credentials.revoke(apex, ccpIssued.credentials[6]!.id, 'academic_misconduct', null);
  await services.organizations.review(
    platform,
    swiftcert.orgId,
    'suspended',
    'Sells diplomas without assessment. Accreditation claims could not be confirmed.',
  );

  // Spread history across the last weeks so dashboards have something to show.
  const all = await db.query<{
    id: string;
    org_id: string;
    status: string;
    valid_until: Date | null;
    valid_from: Date;
  }>('SELECT id, org_id, status, valid_until, valid_from FROM credentials');
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  for (const credential of all.rows) {
    const issuedAt = Math.min(now - day, new Date(credential.valid_from).getTime() + random() * 2 * day);
    await db.query('UPDATE credentials SET created_at = $2 WHERE id = $1', [
      credential.id,
      new Date(issuedAt),
    ]);
    const verifications = Math.floor(random() * 6);
    for (let i = 0; i < verifications; i++) {
      const at = now - Math.floor(random() * 30 * day);
      if (at < issuedAt) continue;
      const roll = random();
      const method = roll < 0.55 ? 'qr' : roll < 0.8 ? 'link' : roll < 0.95 ? 'code' : 'api';
      const expired = credential.valid_until !== null && new Date(credential.valid_until).getTime() < at;
      const verdict = credential.status === 'revoked' ? 'revoked' : expired ? 'expired' : 'verified';
      await db.query(
        'INSERT INTO verification_events (credential_id, org_id, method, verdict, created_at) VALUES ($1, $2, $3, $4, $5)',
        [credential.id, credential.org_id, method, verdict, new Date(at)],
      );
    }
  }

  log.info(
    {
      credentials: all.rows.length,
      sample: {
        verified: bscIssued.credentials[0]!.formattedCode,
        revoked: mbaIssued.credentials[3]!.formattedCode,
        untrusted: swiftIssued.credentials[0]!.formattedCode,
      },
      password: DEMO_PASSWORD,
      accounts: DEMO_ACCOUNTS.map((account) => account.email),
    },
    'Demo data loaded',
  );
}
