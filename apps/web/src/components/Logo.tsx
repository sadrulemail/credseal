import { cn } from './ui';

/** The CredSeal mark: a rosette seal around a check. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-8', className)} aria-hidden>
      <defs>
        <linearGradient id="credseal-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
      </defs>
      <path
        fill="url(#credseal-mark)"
        d="M32 2l7.6 5.5 9.4-.4 3 8.9 7.7 5.4-2.8 9 2.8 9-7.7 5.4-3 8.9-9.4-.4L32 62l-7.6-5.5-9.4.4-3-8.9-7.7-5.4 2.8-9-2.8-9 7.7-5.4 3-8.9 9.4.4z"
      />
      <circle cx="32" cy="32" r="17" fill="#0b1b3a" />
      <path
        d="M24 32.5l5.5 5.5L41 26.5"
        fill="none"
        stroke="#fff"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className={cn('text-lg font-semibold tracking-tight', light ? 'text-white' : 'text-navy-900')}>
        Cred<span className="text-emerald-500">Seal</span>
      </span>
    </span>
  );
}
