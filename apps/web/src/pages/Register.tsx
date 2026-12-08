import { useMutation } from '@tanstack/react-query';
import { Building2, ShieldCheck, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { Alert, Button, Card, Field, fieldErrors, Input, Select } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ORG_KIND_LABELS } from '../lib/format';
import type { Session } from '../lib/types';

const KINDS = [
  'university',
  'college',
  'training_center',
  'certification_body',
  'employer',
  'other',
] as const;

export function Register() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    kind: 'university' as (typeof KINDS)[number],
    country: '',
    website: '',
    accreditation: '',
    registrationNumber: '',
    adminName: '',
    email: '',
    password: '',
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const register = useMutation({
    mutationFn: () =>
      api<Session>('/v1/auth/register', {
        auth: false,
        body: {
          organization: {
            name: form.name,
            kind: form.kind,
            country: form.country || null,
            website: form.website || null,
            accreditation: form.accreditation || null,
            registrationNumber: form.registrationNumber || null,
          },
          admin: { name: form.adminName, email: form.email, password: form.password },
        },
      }),
    onSuccess: (session) => {
      signIn(session);
      navigate('/app', { replace: true });
    },
  });
  const errors = register.isError ? fieldErrors(register.error) : {};

  if (user) return <Navigate to="/app" replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    register.mutate();
  };

  return (
    <div className="mx-auto grid grid-cols-1 max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Register your institution</h1>
        <p className="mt-3 text-slate-500">
          Set up takes minutes. You get your own signing key and a public identity (a did:web DID) that every
          credential you issue points back to.
        </p>
        <ol className="mt-8 space-y-5">
          {[
            [Building2, 'Tell us who you are', 'Your institution’s legal name, website and accreditation.'],
            [
              ShieldCheck,
              'We verify you',
              'Our trust team confirms your registration, usually within one business day. Only verified institutions can issue.',
            ],
            [
              UserRound,
              'Start issuing',
              'Design templates, invite your team and issue one by one or by CSV.',
            ],
          ].map(([Icon, title, text]) => {
            const StepIcon = Icon as typeof Building2;
            return (
              <li key={title as string} className="flex gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <StepIcon className="size-4" />
                </div>
                <div>
                  <p className="font-medium text-slate-900">{title as string}</p>
                  <p className="text-sm text-slate-500">{text as string}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <Card className="p-6 sm:p-8">
        <form onSubmit={submit} className="space-y-6">
          <fieldset className="space-y-4">
            <legend className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
              Institution
            </legend>
            <Field label="Legal name" error={errors['organization.name']}>
              {(id) => (
                <Input
                  id={id}
                  required
                  value={form.name}
                  onChange={set('name')}
                  placeholder="Northbridge University"
                />
              )}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Type">
                {(id) => (
                  <Select id={id} value={form.kind} onChange={set('kind')}>
                    {KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {ORG_KIND_LABELS[kind]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Country" optional>
                {(id) => (
                  <Input id={id} value={form.country} onChange={set('country')} placeholder="Bangladesh" />
                )}
              </Field>
            </div>
            <Field
              label="Website"
              optional
              error={errors['organization.website']}
              hint="Shown to verifiers next to your name."
            >
              {(id) => (
                <Input
                  id={id}
                  value={form.website}
                  onChange={set('website')}
                  placeholder="https://www.example.edu"
                />
              )}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Accreditation" optional>
                {(id) => (
                  <Input
                    id={id}
                    value={form.accreditation}
                    onChange={set('accreditation')}
                    placeholder="UGC charter, ISO 17024…"
                  />
                )}
              </Field>
              <Field label="Registration number" optional>
                {(id) => (
                  <Input id={id} value={form.registrationNumber} onChange={set('registrationNumber')} />
                )}
              </Field>
            </div>
          </fieldset>
          <fieldset className="space-y-4 border-t border-slate-100 pt-6">
            <legend className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
              Your administrator account
            </legend>
            <Field label="Your name" error={errors['admin.name']}>
              {(id) => (
                <Input
                  id={id}
                  required
                  value={form.adminName}
                  onChange={set('adminName')}
                  autoComplete="name"
                />
              )}
            </Field>
            <Field label="Work e-mail" error={errors['admin.email']}>
              {(id) => (
                <Input
                  id={id}
                  type="email"
                  required
                  value={form.email}
                  onChange={set('email')}
                  autoComplete="email"
                />
              )}
            </Field>
            <Field
              label="Password"
              error={errors['admin.password']}
              hint="At least 10 characters, mixing letters with numbers or symbols."
            >
              {(id) => (
                <Input
                  id={id}
                  type="password"
                  required
                  value={form.password}
                  onChange={set('password')}
                  autoComplete="new-password"
                />
              )}
            </Field>
          </fieldset>
          {register.isError && !Object.keys(errors).length && (
            <Alert tone="error">{errorMessage(register.error)}</Alert>
          )}
          <Button type="submit" size="lg" className="w-full" loading={register.isPending}>
            Create institution account
          </Button>
          <p className="text-center text-sm text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-medium text-navy-700 hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </Card>
    </div>
  );
}
