import type { CertificateDesign } from '../lib/types';
import { formatDate } from '../lib/format';
import { QrCode } from './QrCode';
import { cn } from './ui';

export interface CertificateProps {
  design: CertificateDesign;
  issuer: { name: string; logoUrl?: string | null };
  recipientName: string;
  title: string;
  achievementType: string;
  description?: string | null;
  grade?: string | null;
  learnerId?: string | null;
  completedOn?: string | null;
  issuedOn: string;
  validUntil?: string | null;
  code: string;
  verifyUrl: string;
  fingerprint?: string | null;
  revoked?: boolean;
  className?: string;
}

const DEGREES = new Set(['BachelorDegree', 'MasterDegree', 'DoctoralDegree', 'AssociateDegree']);

function phrase(type: string): string {
  if (DEGREES.has(type)) return 'has been conferred the degree of';
  if (type === 'Diploma') return 'has been awarded the';
  if (type === 'Certification' || type === 'License') return 'has earned the professional certification';
  if (type === 'CertificateOfCompletion' || type === 'Course' || type === 'MicroCredential') {
    return 'has successfully completed';
  }
  if (type === 'Award' || type === 'Badge') return 'has been awarded';
  return 'is awarded this certificate for';
}

function heading(type: string): string {
  if (DEGREES.has(type) || type === 'Diploma') return 'Degree Certificate';
  if (type === 'Certification' || type === 'License') return 'Certificate of Certification';
  if (type === 'CertificateOfCompletion' || type === 'Course') return 'Certificate of Completion';
  if (type === 'Award') return 'Certificate of Award';
  return 'Certificate';
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => /^[A-Z\u0980-\u09FF]/.test(word))
    .slice(0, 3)
    .map((word) => word[0])
    .join('');
}

function IssuerMark({
  issuer,
  accent,
  className,
}: {
  issuer: CertificateProps['issuer'];
  accent: string;
  className?: string;
}) {
  if (issuer.logoUrl) {
    return <img src={issuer.logoUrl} alt="" className={cn('object-contain', className)} />;
  }
  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-full font-serif font-semibold text-white',
        className,
      )}
      style={{ background: accent, fontSize: '1.6cqw' }}
      aria-hidden
    >
      {initials(issuer.name) || '★'}
    </div>
  );
}

/** Embossed-style seal with the issuer's initials, in the template colour. */
function Seal({ accent, label, className }: { accent: string; label: string; className?: string }) {
  const points = Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * Math.PI * 2;
    const radius = i % 2 === 0 ? 50 : 45;
    return `${(50 + radius * Math.cos(angle)).toFixed(2)},${(50 + radius * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <polygon points={points} fill={accent} />
      <circle cx="50" cy="50" r="38" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2" />
      <circle
        cx="50"
        cy="50"
        r="33"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="0.8"
        strokeDasharray="2 2"
      />
      <text
        x="50"
        y="47"
        textAnchor="middle"
        fill="#fff"
        fontFamily="Georgia, serif"
        fontSize="16"
        fontWeight="700"
      >
        {label}
      </text>
      <text
        x="50"
        y="62"
        textAnchor="middle"
        fill="#fff"
        fontFamily="Georgia, serif"
        fontSize="6.5"
        letterSpacing="1.5"
      >
        {/* Decorative only: the seal never claims a verification result, which only a check can give. */}
        OFFICIAL
      </text>
    </svg>
  );
}

function VerifyBlock({
  props,
  align = 'right',
}: {
  props: CertificateProps;
  align?: 'left' | 'right' | 'center';
}) {
  const display = props.verifyUrl.replace(/^https?:\/\//, '');
  return (
    <div
      className={cn(
        'flex items-end gap-[1.2cqw]',
        align === 'left' && 'flex-row-reverse justify-end',
        align === 'center' && 'justify-center',
      )}
    >
      <div
        className={cn('leading-tight text-slate-500', align === 'left' ? 'text-left' : 'text-right')}
        style={{ fontSize: '0.95cqw' }}
      >
        <p className="font-semibold tracking-wide text-slate-700 uppercase" style={{ fontSize: '0.85cqw' }}>
          Verify authenticity
        </p>
        <p className="font-mono font-semibold text-slate-800" style={{ fontSize: '1.2cqw' }}>
          {props.code}
        </p>
        <p className="max-w-[18cqw] truncate">{display}</p>
        {props.fingerprint && <p className="font-mono">Fingerprint {props.fingerprint}</p>}
      </div>
      <QrCode
        value={`${props.verifyUrl}?via=qr`}
        className="w-[8.5cqw] shrink-0 rounded-sm"
        title={`Scan to verify ${props.code}`}
      />
    </div>
  );
}

function Details({ props, className }: { props: CertificateProps; className?: string }) {
  const items = [
    props.grade && ['Result', props.grade],
    props.completedOn && ['Completed', formatDate(props.completedOn)],
    ['Issued', formatDate(props.issuedOn)],
    props.validUntil && ['Valid until', formatDate(props.validUntil)],
    props.learnerId && ['Learner ID', props.learnerId],
  ].filter(Boolean) as [string, string][];
  return (
    <dl
      className={cn('flex flex-wrap gap-x-[2.4cqw] gap-y-[0.6cqw]', className)}
      style={{ fontSize: '1.1cqw' }}
    >
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="tracking-wider text-slate-500 uppercase" style={{ fontSize: '0.8cqw' }}>
            {label}
          </dt>
          <dd className="font-medium text-slate-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Signatories({
  design,
  className,
  light,
}: {
  design: CertificateDesign;
  className?: string;
  light?: boolean;
}) {
  if (!design.signatories.length) return null;
  return (
    <div className={cn('flex gap-[3cqw]', className)}>
      {design.signatories.map((signatory) => (
        <div key={`${signatory.name}-${signatory.title}`} className="min-w-[14cqw] text-center">
          <p
            className={cn('font-serif italic', light ? 'text-white/90' : 'text-slate-700')}
            style={{ fontSize: '1.7cqw' }}
          >
            {signatory.name}
          </p>
          <div className={cn('my-[0.4cqw] h-px', light ? 'bg-white/40' : 'bg-slate-400')} />
          <p
            className={cn('font-medium', light ? 'text-white/90' : 'text-slate-800')}
            style={{ fontSize: '1cqw' }}
          >
            {signatory.name}
          </p>
          <p className={light ? 'text-white/60' : 'text-slate-500'} style={{ fontSize: '0.9cqw' }}>
            {signatory.title}
          </p>
        </div>
      ))}
    </div>
  );
}

function RevokedStamp() {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
      aria-label="Revoked"
    >
      <span
        className="-rotate-[18deg] rounded-[1cqw] border-[0.5cqw] border-red-600/80 px-[3cqw] py-[0.6cqw] font-black tracking-[0.3em] text-red-600/80 uppercase"
        style={{ fontSize: '7cqw' }}
      >
        Revoked
      </span>
    </div>
  );
}

function Classic(props: CertificateProps) {
  const { design, issuer } = props;
  return (
    <div className="absolute inset-0 bg-[#fffdf7] p-[2.2cqw]">
      <div className="absolute inset-[1.2cqw] border-[0.35cqw]" style={{ borderColor: design.accent }} />
      <div
        className="absolute inset-[1.9cqw] border-[0.12cqw]"
        style={{ borderColor: design.accent, opacity: 0.6 }}
      />
      <div className="relative flex h-full flex-col items-center px-[6cqw] pt-[3.2cqw] pb-[2.2cqw] text-center">
        <IssuerMark issuer={issuer} accent={design.accent} className="size-[6.5cqw]" />
        <p
          className="mt-[1.2cqw] font-serif font-semibold tracking-[0.18em] uppercase"
          style={{ color: design.accent, fontSize: '2cqw' }}
        >
          {issuer.name}
        </p>
        <p className="mt-[0.6cqw] tracking-[0.35em] text-slate-500 uppercase" style={{ fontSize: '1cqw' }}>
          {heading(props.achievementType)}
        </p>
        <div className="min-h-[1.5cqw] flex-1" />
        <p className="font-serif text-slate-600 italic" style={{ fontSize: '1.5cqw' }}>
          This is to certify that
        </p>
        <p
          className="mt-[0.6cqw] max-w-full font-serif leading-tight text-slate-900 italic"
          style={{ fontSize: '4.4cqw' }}
        >
          {props.recipientName}
        </p>
        <div
          className="mt-[0.8cqw] h-[0.15cqw] w-[30cqw]"
          style={{ background: design.accent, opacity: 0.5 }}
        />
        <p className="mt-[1.2cqw] font-serif text-slate-600 italic" style={{ fontSize: '1.4cqw' }}>
          {phrase(props.achievementType)}
        </p>
        <p
          className="mt-[0.5cqw] font-serif font-semibold text-slate-900"
          style={{ fontSize: '2.5cqw', lineHeight: 1.2 }}
        >
          {props.title}
        </p>
        {props.description && (
          <p className="mt-[0.8cqw] max-w-[62cqw] text-slate-500" style={{ fontSize: '1.05cqw' }}>
            {props.description}
          </p>
        )}
        <Details props={props} className="mt-[1.4cqw] justify-center text-center" />
        <div className="min-h-[1.5cqw] flex-1" />
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-end gap-[2cqw]">
          <Signatories design={design} className="justify-start" />
          <Seal accent={design.accent} label={initials(issuer.name).slice(0, 3)} className="w-[9cqw]" />
          <VerifyBlock props={props} />
        </div>
        {design.footer && (
          <p className="mt-[0.8cqw] text-slate-400" style={{ fontSize: '0.85cqw' }}>
            {design.footer}
          </p>
        )}
      </div>
    </div>
  );
}

function Modern(props: CertificateProps) {
  const { design, issuer } = props;
  return (
    <div className="absolute inset-0 flex bg-white">
      <div
        className="relative flex w-[27%] flex-col justify-between overflow-hidden p-[2.6cqw] text-white"
        style={{ background: design.accent }}
      >
        <div className="absolute -top-[8cqw] -right-[10cqw] size-[24cqw] rounded-full bg-white/10" />
        <div className="absolute -bottom-[6cqw] -left-[8cqw] size-[20cqw] rounded-full bg-black/10" />
        <div className="relative">
          <div className="rounded-[0.8cqw] bg-white p-[0.8cqw] inline-block">
            <IssuerMark issuer={issuer} accent={design.accent} className="size-[5cqw]" />
          </div>
          <p className="mt-[1.4cqw] font-semibold leading-tight" style={{ fontSize: '1.9cqw' }}>
            {issuer.name}
          </p>
        </div>
        <div className="relative">
          <div className="inline-block rounded-[0.6cqw] bg-white p-[0.6cqw]">
            <QrCode
              value={`${props.verifyUrl}?via=qr`}
              className="w-[10cqw]"
              title={`Scan to verify ${props.code}`}
            />
          </div>
          <p className="mt-[0.8cqw] tracking-wider text-white/70 uppercase" style={{ fontSize: '0.8cqw' }}>
            Verification code
          </p>
          <p className="font-mono font-semibold" style={{ fontSize: '1.4cqw' }}>
            {props.code}
          </p>
          <p className="truncate text-white/70" style={{ fontSize: '0.85cqw' }}>
            {props.verifyUrl.replace(/^https?:\/\//, '')}
          </p>
        </div>
      </div>
      <div className="flex flex-1 flex-col px-[4.5cqw] py-[4cqw]">
        <p
          className="font-semibold tracking-[0.3em] uppercase"
          style={{ color: design.accent, fontSize: '1.1cqw' }}
        >
          {heading(props.achievementType)}
        </p>
        <div className="min-h-[2cqw] flex-1" />
        <p className="text-slate-500" style={{ fontSize: '1.4cqw' }}>
          Presented to
        </p>
        <p
          className="mt-[0.4cqw] font-bold tracking-tight text-slate-900"
          style={{ fontSize: '4.6cqw', lineHeight: 1.1 }}
        >
          {props.recipientName}
        </p>
        <p className="mt-[1.6cqw] text-slate-500" style={{ fontSize: '1.4cqw' }}>
          who {phrase(props.achievementType)}
        </p>
        <p
          className="mt-[0.4cqw] font-semibold text-slate-900"
          style={{ fontSize: '2.6cqw', lineHeight: 1.2 }}
        >
          {props.title}
        </p>
        {props.description && (
          <p className="mt-[1cqw] max-w-[55cqw] text-slate-500" style={{ fontSize: '1.1cqw' }}>
            {props.description}
          </p>
        )}
        <Details props={props} className="mt-[2cqw]" />
        <div className="min-h-[2cqw] flex-1" />
        <div className="flex items-end justify-between gap-[2cqw]">
          <Signatories design={design} />
          {props.fingerprint && (
            <p className="font-mono text-slate-400" style={{ fontSize: '0.85cqw' }}>
              Fingerprint {props.fingerprint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Minimal(props: CertificateProps) {
  const { design, issuer } = props;
  return (
    <div className="absolute inset-0 bg-white">
      <div className="h-[1cqw]" style={{ background: design.accent }} />
      <div className="flex h-[calc(100%-1cqw)] flex-col px-[6cqw] py-[4cqw]">
        <div className="flex items-center gap-[1.2cqw]">
          <IssuerMark issuer={issuer} accent={design.accent} className="size-[4.5cqw]" />
          <p className="font-semibold text-slate-800" style={{ fontSize: '1.7cqw' }}>
            {issuer.name}
          </p>
        </div>
        <div className="min-h-[3cqw] flex-1" />
        <p className="font-medium tracking-[0.25em] text-slate-400 uppercase" style={{ fontSize: '1cqw' }}>
          {heading(props.achievementType)}
        </p>
        <p
          className="mt-[1cqw] font-semibold tracking-tight text-slate-900"
          style={{ fontSize: '4.8cqw', lineHeight: 1.1 }}
        >
          {props.recipientName}
        </p>
        <p className="mt-[1.6cqw] text-slate-500" style={{ fontSize: '1.4cqw' }}>
          {phrase(props.achievementType)}{' '}
          <span className="font-semibold" style={{ color: design.accent }}>
            {props.title}
          </span>
        </p>
        {props.description && (
          <p className="mt-[1cqw] max-w-[60cqw] text-slate-500" style={{ fontSize: '1.1cqw' }}>
            {props.description}
          </p>
        )}
        <Details props={props} className="mt-[2.4cqw]" />
        <div className="min-h-[2cqw] flex-1" />
        <div className="flex items-end justify-between gap-[2cqw] border-t border-slate-200 pt-[1.6cqw]">
          <Signatories design={design} className="gap-[4cqw]" />
          <VerifyBlock props={props} />
        </div>
      </div>
    </div>
  );
}

/**
 * A printable certificate (A4 landscape). Everything scales with the container width
 * (container query units), so the same component serves thumbnails, previews and print.
 */
export function Certificate(props: CertificateProps) {
  const Layout =
    props.design.layout === 'modern' ? Modern : props.design.layout === 'minimal' ? Minimal : Classic;
  return (
    <div
      className={cn(
        'print-certificate @container relative aspect-[297/210] w-full overflow-hidden rounded-lg bg-white shadow-xl ring-1 ring-slate-900/10',
        props.className,
      )}
    >
      <Layout {...props} />
      {props.revoked && <RevokedStamp />}
    </div>
  );
}
