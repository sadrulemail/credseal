import { useMutation } from '@tanstack/react-query';
import { LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { LogoMark } from '../components/Logo';
import { Alert, Button, Card, Field, Input } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { Session } from '../lib/types';

const DEMO = import.meta.env.VITE_DEMO_ACCOUNTS === 'true';
const DEMO_PASSWORD = 'Demo-Password-2026';
const DEMO_ACCOUNTS = [
  ['registrar@northbridge.example', 'University registrar (administrator)'],
  ['officer@northbridge.example', 'University issuing officer'],
  ['admin@apexcloud.example', 'Training centre administrator'],
  ['admin@meridian.example', 'College awaiting verification'],
  ['admin@credseal.example', 'Platform trust team'],
] as const;

export function Login() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => api<Session>('/v1/auth/login', { body: { email, password }, auth: false }),
    onSuccess: (session) => {
      signIn(session);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? (session.platform ? '/app/admin' : '/app'), { replace: true });
    },
  });

  if (user) return <Navigate to="/app" replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    login.mutate();
  };

  return (
    <div className="mx-auto grid grid-cols-1 max-w-5xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2">
      <Card className="p-8">
        <LogoMark className="size-10" />
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">Sign in to your console</h1>
        <p className="mt-1 text-sm text-slate-500">For staff of issuing institutions.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="E-mail">
            {(id) => (
              <Input
                id={id}
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </Field>
          <Field label="Password">
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            )}
          </Field>
          {login.isError && <Alert tone="error">{errorMessage(login.error)}</Alert>}
          <Button type="submit" className="w-full" loading={login.isPending}>
            <LogIn className="size-4" /> Sign in
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">
          New institution?{' '}
          <Link to="/register" className="font-medium text-navy-700 hover:underline">
            Register to start issuing
          </Link>
        </p>
      </Card>
      {DEMO ? (
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">Demo accounts</h2>
          <p className="mt-1 text-sm text-slate-500">
            Password for all:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
              {DEMO_PASSWORD}
            </code>
          </p>
          <div className="mt-4 space-y-2">
            {DEMO_ACCOUNTS.map(([account, role]) => (
              <button
                key={account}
                type="button"
                onClick={() => {
                  setEmail(account);
                  setPassword(DEMO_PASSWORD);
                }}
                className="block w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition hover:border-navy-600 hover:shadow"
              >
                <p className="text-sm font-medium text-slate-900">{role}</p>
                <p className="font-mono text-xs text-slate-500">{account}</p>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="hidden flex-col justify-center lg:flex">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Looking to check a certificate?
          </h2>
          <p className="mt-2 text-slate-500">
            You don’t need an account. Scan its QR code or enter its verification code.
          </p>
          <Link to="/verify" className="mt-4 font-medium text-navy-700 hover:underline">
            Verify a certificate →
          </Link>
        </div>
      )}
    </div>
  );
}
