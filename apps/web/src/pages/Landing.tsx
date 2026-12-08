import { normalizeCode } from '@credseal/core';
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  Building2,
  FileCheck2,
  Fingerprint,
  GraduationCap,
  KeyRound,
  Lock,
  QrCode,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Certificate } from '../components/Certificate';
import { buttonClass, Input } from '../components/ui';

const SAMPLE = {
  design: {
    layout: 'classic' as const,
    accent: '#1e3a8a',
    signatories: [
      { name: 'Prof. Anisur Rahman', title: 'Vice-Chancellor' },
      { name: 'Dr. Shirin Akhter', title: 'Registrar' },
    ],
  },
  issuer: { name: 'Northbridge University' },
  recipientName: 'Ayesha Rahman',
  title: 'Bachelor of Science in Computer Science and Engineering',
  achievementType: 'BachelorDegree',
  grade: 'CGPA 3.91 / 4.00',
  completedOn: '2026-06-30',
  issuedOn: '2026-07-15T00:00:00Z',
  code: '7K2M-9QXD-4TPA',
  fingerprint: '3F9A-01C2-77DE-B410',
};

const STEPS = [
  {
    icon: FileCheck2,
    title: 'Issue',
    text: 'Design a template once, then issue one certificate or thousands from a CSV. Each is signed with your institution’s own Ed25519 key.',
  },
  {
    icon: QrCode,
    title: 'Share',
    text: 'Graduates get a print-ready PDF with a QR code, a shareable link, a LinkedIn button and the portable credential file.',
  },
  {
    icon: ShieldCheck,
    title: 'Verify',
    text: 'Employers scan the QR code. In seconds they see who issued it, that nothing was altered, and that it has not been revoked.',
  },
];

const AUDIENCES = [
  {
    icon: GraduationCap,
    title: 'Universities and colleges',
    points: [
      'Convocation-scale bulk issuance from your student records',
      'Degrees, diplomas and transcripts in Open Badges 3.0',
      'Stop fake-degree enquiries from reaching the registrar',
    ],
  },
  {
    icon: Building2,
    title: 'Training centres and certification bodies',
    points: [
      'Certifications that expire and renew automatically',
      'API keys for your LMS or exam platform',
      'Revoke instantly for misconduct or errors',
    ],
  },
  {
    icon: Users,
    title: 'Employers and admissions offices',
    points: [
      'Verify in seconds by QR, link, code or file, with no account needed',
      'Clear verdicts: authentic, revoked, expired or forged',
      'Print a verification report for your HR file',
    ],
  },
];

const SECURITY = [
  {
    icon: Fingerprint,
    title: 'Tamper-evident',
    text: 'Change one character of a signed certificate and verification fails.',
  },
  {
    icon: Ban,
    title: 'Instant revocation',
    text: 'W3C Bitstring Status Lists: revocations reach every verifier at once, privately.',
  },
  {
    icon: BadgeCheck,
    title: 'Vetted issuers',
    text: 'Institutions are verified before they can issue. Diploma mills get suspended.',
  },
  {
    icon: KeyRound,
    title: 'Key rotation and recovery',
    text: 'Rotate keys any time; after a compromise, re-sign every credential in one step.',
  },
  {
    icon: ScrollText,
    title: 'Transparency ledger',
    text: 'Every issuance and revocation is chained into a public, append-only log.',
  },
  {
    icon: Lock,
    title: 'Privacy by design',
    text: 'E-mail addresses are salted and hashed. Files you upload are verified in your browser.',
  },
];

const STANDARDS = [
  ['W3C Verifiable Credentials 2.0', 'The data model governments and wallets are adopting'],
  ['1EdTech Open Badges 3.0', 'The education standard for achievements and degrees'],
  ['Data Integrity EdDSA', 'eddsa-jcs-2022: Ed25519 signatures over canonical JSON'],
  ['Bitstring Status List 1.0', 'Privacy-preserving revocation at web scale'],
  ['did:web', 'Issuer identity anchored to a web domain'],
  ['OpenAPI 3', 'A documented REST API for every integration'],
];

export function Landing() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const origin = typeof window === 'undefined' ? 'https://credseal.example' : window.location.origin;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeCode(code);
    if (!normalized)
      return setError('That does not look like a verification code. Codes look like 7K2M-9QXD-4TPA.');
    navigate(`/v/${normalized}?via=code`);
  };

  return (
    <div>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.25),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(59,130,246,0.18),transparent_50%)]" />
        <div className="relative mx-auto grid grid-cols-1 max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-emerald-300">
              <Sparkles className="size-3.5" /> Built on W3C Verifiable Credentials 2.0 and Open Badges 3.0
            </p>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
              Certificates that <span className="text-emerald-400">can’t be faked.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-300">
              CredSeal lets universities and training centres issue cryptographically signed degrees and
              certifications. Anyone can verify them in seconds by QR code, with no phone calls or e-mails to
              the registrar.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className={buttonClass('success', 'lg')}>
                Start issuing <ArrowRight className="size-4" />
              </Link>
              <Link
                to="/verify"
                className={buttonClass(
                  'secondary',
                  'lg',
                  'bg-white/10 text-white ring-white/20 hover:bg-white/15',
                )}
              >
                Verify a certificate
              </Link>
            </div>
            <form onSubmit={submit} className="mt-10 max-w-md">
              <label htmlFor="hero-code" className="text-sm font-medium text-slate-300">
                Have a certificate? Enter its verification code
              </label>
              <div className="mt-2 flex gap-2">
                <Input
                  id="hero-code"
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                    setError(null);
                  }}
                  placeholder="7K2M-9QXD-4TPA"
                  autoComplete="off"
                  spellCheck={false}
                  className="bg-white/95 font-mono uppercase"
                />
                <button type="submit" className={buttonClass('success')}>
                  <Search className="size-4" /> Verify
                </button>
              </div>
              {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
            </form>
          </div>
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl bg-emerald-400/10 blur-2xl" />
            <Certificate
              {...SAMPLE}
              verifyUrl={`${origin}/v/7K2M9QXD4TPA`}
              className="relative rotate-1 shadow-2xl"
            />
            <div className="absolute -bottom-5 -left-3 flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm shadow-xl ring-1 ring-slate-900/5 sm:-left-6">
              <ShieldCheck className="size-5 text-emerald-600" />
              <div>
                <p className="font-semibold text-slate-900">Authentic credential</p>
                <p className="text-xs text-slate-500">Signature valid · Not revoked</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
            From convocation to job offer
          </h2>
          <p className="mt-3 text-slate-500">
            One signed record replaces stamped photocopies, phone calls and weeks-long background checks.
          </p>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <div
              key={step.title}
              className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <span className="absolute top-6 right-6 text-5xl font-bold text-slate-100">{index + 1}</span>
              <div className="flex size-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                <step.icon className="size-5" />
              </div>
              <h3 className="mt-5 text-lg font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm text-slate-500">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-6 px-4 py-20 sm:px-6 lg:grid-cols-3">
          {AUDIENCES.map((audience) => (
            <div key={audience.title} className="rounded-2xl bg-slate-50 p-7">
              <audience.icon className="size-7 text-emerald-600" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900">{audience.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {audience.points.map((point) => (
                  <li key={point} className="flex gap-2.5 text-sm text-slate-600">
                    <BadgeCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
              Security you can explain to an auditor
            </h2>
            <p className="mt-3 text-slate-500">
              No blockchain fees, no proprietary formats. Credentials are signed with each institution’s own
              key and verify anywhere, even without CredSeal, using open standards.
            </p>
            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {STANDARDS.map(([name, text]) => (
                <div key={name} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <p className="text-sm font-semibold text-slate-900">{name}</p>
                  <p className="text-xs text-slate-500">{text}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {SECURITY.map((item) => (
              <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <item.icon className="size-5" />
                </div>
                <h3 className="mt-4 font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-500">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-navy-900 px-8 py-14 text-center text-white sm:px-16">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.2),transparent_60%)]" />
          <div className="relative">
            <h2 className="text-3xl font-semibold tracking-tight">
              Issue your first verifiable certificate today
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-slate-300">
              Register your institution, design a template and issue in minutes. Verification is free,
              forever, for everyone.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/register" className={buttonClass('success', 'lg')}>
                Register your institution
              </Link>
              <Link
                to="/verify"
                className={buttonClass(
                  'secondary',
                  'lg',
                  'bg-white/10 text-white ring-white/20 hover:bg-white/15',
                )}
              >
                <Upload className="size-4" /> Verify a file
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
