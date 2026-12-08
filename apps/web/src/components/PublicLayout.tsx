import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../lib/auth';
import { Logo } from './Logo';
import { buttonClass, cn } from './ui';

const NAV = [
  { to: '/verify', label: 'Verify a certificate' },
  { to: '/directory', label: 'Issuers' },
  { to: '/ledger', label: 'Transparency' },
];

export function PublicLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="CredSeal home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive ? 'text-navy-900' : 'text-slate-600 hover:text-slate-900',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to="/app" className={buttonClass('primary', 'sm')}>
                Open console
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonClass('ghost', 'sm')}>
                  Sign in
                </Link>
                <Link to="/register" className={buttonClass('primary', 'sm')}>
                  Start issuing
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            className="rounded-md p-2 text-slate-600 md:hidden"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-slate-100 px-4 py-3 md:hidden">
            {[...NAV, user ? { to: '/app', label: 'Open console' } : { to: '/login', label: 'Sign in' }].map(
              (item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {item.label}
                </Link>
              ),
            )}
          </nav>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="no-print border-t border-slate-200 bg-white">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-slate-500">
              Tamper-evident digital certificates for universities, training centres and certification bodies.
              Verifiable by anyone, in seconds.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Verify</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              <li>
                <Link to="/verify" className="hover:text-slate-900">
                  Check a certificate
                </Link>
              </li>
              <li>
                <Link to="/directory" className="hover:text-slate-900">
                  Verified issuers
                </Link>
              </li>
              <li>
                <Link to="/ledger" className="hover:text-slate-900">
                  Transparency ledger
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Developers</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-500">
              <li>
                <a href="/docs" className="hover:text-slate-900">
                  API reference
                </a>
              </li>
              <li>
                <Link to="/register" className="hover:text-slate-900">
                  Become an issuer
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
          W3C Verifiable Credentials 2.0 · Open Badges 3.0 · Ed25519 · Bitstring Status List
        </div>
      </footer>
    </div>
  );
}
