import {
  Award,
  FileStack,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  Stamp,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { Logo } from './Logo';
import { Alert, cn, Loading, OrgStatusBadge } from './ui';

export function ConsoleLayout() {
  const { user, organization, platform, loading, signOut, can } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  if (loading) return <Loading label="Opening your console…" />;
  if (!user || !organization) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const nav = platform
    ? [
        { to: '/app/admin', label: 'Issuer review', icon: ShieldCheck, end: false },
        { to: '/ledger', label: 'Transparency ledger', icon: ScrollText, end: false },
        { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
      ]
    : [
        { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/app/credentials', label: 'Credentials', icon: Award, end: false },
        ...(can('admin', 'issuer')
          ? [
              { to: '/app/issue', label: 'Issue credential', icon: Stamp, end: true },
              { to: '/app/issue/bulk', label: 'Bulk issue (CSV)', icon: Upload, end: false },
            ]
          : []),
        { to: '/app/templates', label: 'Templates', icon: FileStack, end: false },
        { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
      ];

  if (platform && location.pathname === '/app') return <Navigate to="/app/admin" replace />;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center px-5">
        <Link to="/" onClick={() => setOpen(false)}>
          <Logo light />
        </Link>
      </div>
      <div className="mx-3 mb-4 rounded-xl bg-white/5 p-3">
        <p className="truncate text-sm font-medium text-white">{organization.name}</p>
        <p className="mt-0.5 truncate text-xs text-slate-400">
          {platform ? 'Platform operator' : organization.did}
        </p>
      </div>
      <nav className="flex-1 space-y-0.5 px-3">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white',
              )
            }
          >
            <item.icon className="size-4" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="flex size-8 items-center justify-center rounded-full bg-emerald-500/20 text-sm font-semibold text-emerald-300">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-xs text-slate-400 capitalize">{user.role}</p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="no-print fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-950 lg:block">
        {sidebar}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-navy-950">{sidebar}</aside>
        </div>
      )}
      <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md p-1.5 text-slate-600"
          aria-label="Open menu"
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
        <Logo />
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
        {!platform && organization.status !== 'verified' && (
          <Alert
            tone={organization.status === 'suspended' ? 'error' : 'warning'}
            className="no-print mb-6"
            title={
              organization.status === 'suspended' ? 'Your organisation is suspended' : 'Awaiting verification'
            }
          >
            {organization.status === 'suspended'
              ? `Issuing is disabled and your credentials verify as untrusted.${organization.reviewNote ? ` Reason: ${organization.reviewNote}` : ''}`
              : 'Our trust team is checking your institution’s registration. Meanwhile you can set up your profile and templates; issuing opens once you are verified.'}
            <span className="ml-1 inline-block align-middle">
              <OrgStatusBadge status={organization.status} />
            </span>
          </Alert>
        )}
        {user.mustChangePassword && (
          <Alert tone="warning" className="no-print mb-6" title="You are using a temporary password">
            Choose your own password in{' '}
            <Link to="/app/settings?tab=account" className="font-medium underline">
              Settings → My account
            </Link>
            .
          </Alert>
        )}
        <Outlet />
      </main>
    </div>
  );
}
