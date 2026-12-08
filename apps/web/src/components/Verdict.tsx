import type { CheckStatus, Verdict, VerificationCheck, VerificationReport } from '@credseal/core';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  XCircle,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatDateTime } from '../lib/format';
import { cn } from './ui';

const VERDICTS: Record<
  Verdict,
  { title: string; tone: 'green' | 'amber' | 'red'; icon: ReactNode; text: string }
> = {
  verified: {
    title: 'Authentic credential',
    tone: 'green',
    icon: <ShieldCheck className="size-8" />,
    text: 'Issued by the institution named below, unchanged since it was signed, and not revoked.',
  },
  revoked: {
    title: 'Revoked by the issuer',
    tone: 'red',
    icon: <ShieldX className="size-8" />,
    text: 'The issuing institution has withdrawn this credential. It is no longer valid.',
  },
  suspended: {
    title: 'Suspended by the issuer',
    tone: 'amber',
    icon: <ShieldAlert className="size-8" />,
    text: 'The issuing institution has temporarily suspended this credential.',
  },
  expired: {
    title: 'Expired',
    tone: 'amber',
    icon: <ShieldAlert className="size-8" />,
    text: 'This credential was genuine, but its validity period has ended.',
  },
  not_yet_valid: {
    title: 'Not yet valid',
    tone: 'amber',
    icon: <ShieldAlert className="size-8" />,
    text: 'This credential only becomes valid at a later date.',
  },
  untrusted: {
    title: 'Issuer not trusted',
    tone: 'red',
    icon: <ShieldX className="size-8" />,
    text: 'The signature is intact, but the platform has suspended this issuer. Do not rely on this credential.',
  },
  invalid: {
    title: 'Not authentic',
    tone: 'red',
    icon: <ShieldX className="size-8" />,
    text: 'This credential failed verification: it was altered, forged, or signed with a revoked key.',
  },
};

const BANNER = {
  green: 'bg-gradient-to-br from-emerald-600 to-emerald-700 text-white',
  amber: 'bg-gradient-to-br from-amber-500 to-amber-600 text-white',
  red: 'bg-gradient-to-br from-red-600 to-red-700 text-white',
};

export function verdictTone(verdict: Verdict) {
  return VERDICTS[verdict].tone;
}

export function VerdictBanner({ report, extra }: { report: VerificationReport; extra?: ReactNode }) {
  const verdict = VERDICTS[report.verdict];
  const warning = report.verdict === 'verified' && report.checks.some((check) => check.status === 'warn');
  const tone = warning ? 'amber' : verdict.tone;
  return (
    <div className={cn('rounded-2xl p-6 shadow-lg', BANNER[tone])}>
      <div className="flex items-start gap-4">
        <div className="rounded-xl bg-white/15 p-2.5">{verdict.icon}</div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold tracking-widest text-white/75 uppercase">Verification result</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {warning ? 'Authentic signature, issuer not yet vetted' : verdict.title}
          </h1>
          <p className="mt-1.5 text-sm text-white/90">
            {warning
              ? 'The signature checks out, but read the warnings below before relying on this credential.'
              : verdict.text}
          </p>
          <p className="mt-3 text-xs text-white/70">Checked {formatDateTime(report.checkedAt)}</p>
          {extra}
        </div>
      </div>
    </div>
  );
}

const CHECK_ICONS: Record<CheckStatus, ReactNode> = {
  pass: <CheckCircle2 className="size-5 text-emerald-600" />,
  fail: <XCircle className="size-5 text-red-600" />,
  warn: <AlertTriangle className="size-5 text-amber-500" />,
  skip: <Circle className="size-5 text-slate-300" />,
};

export function CheckList({ checks }: { checks: VerificationCheck[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {checks.map((check) => (
        <li key={check.id} className="flex gap-3 px-5 py-3.5">
          <span className="mt-0.5 shrink-0">{CHECK_ICONS[check.status]}</span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">{check.label}</p>
            <p className="text-sm [overflow-wrap:anywhere] text-slate-500">{check.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
