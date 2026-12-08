import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, FileStack, LayoutTemplate, Plus, Stamp, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Certificate } from '../../components/Certificate';
import { QrCode } from '../../components/QrCode';
import {
  Alert,
  Button,
  buttonClass,
  Card,
  CopyButton,
  EmptyState,
  Field,
  fieldErrors,
  Input,
  LinkButton,
  Loading,
  PageHeader,
  Select,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { achievementLabel, addMonths } from '../../lib/format';
import { useTemplates } from '../../lib/hooks';
import type { Credential } from '../../lib/types';

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = { name: '', email: '', learnerId: '', grade: '', completedOn: '', validUntil: '' };

export function Issue() {
  const { organization, can } = useAuth();
  const [params] = useSearchParams();
  const templates = useTemplates();
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState(params.get('template') ?? '');
  const [form, setForm] = useState(EMPTY);
  const [issued, setIssued] = useState<Credential | null>(null);

  const templateId = chosen || templates.data?.[0]?.id || '';
  const template = templates.data?.find((item) => item.id === templateId);
  const set = (field: keyof typeof EMPTY) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const issue = useMutation({
    mutationFn: () =>
      api<Credential>('/v1/credentials', {
        body: {
          templateId,
          recipient: {
            name: form.name,
            email: form.email || null,
            learnerId: form.learnerId || null,
            grade: form.grade || null,
            completedOn: form.completedOn || null,
            validUntil: form.validUntil || null,
          },
        },
      }),
    onSuccess: async (credential) => {
      setIssued(credential);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await Promise.all(
        ['credentials', 'dashboard', 'templates'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  const errors = fieldErrors(issue.error);

  if (templates.isPending) return <Loading />;
  if (!can('admin', 'issuer')) {
    return (
      <Alert tone="warning">
        Your role can view credentials but not issue them. Ask an administrator for issuer access.
      </Alert>
    );
  }
  if (!templates.data?.length) {
    return (
      <div>
        <PageHeader title="Issue a credential" />
        <EmptyState
          icon={<LayoutTemplate className="size-6" />}
          title="Create a template first"
          description="A template holds what every credential of one programme shares: its title, criteria and certificate design."
          action={
            <LinkButton to="/app/templates/new">
              <Plus className="size-4" /> New template
            </LinkButton>
          }
        />
      </div>
    );
  }

  if (issued) {
    return (
      <div className="mx-auto max-w-3xl">
        <Card className="overflow-hidden">
          <div className="flex items-start gap-4 border-b border-emerald-100 bg-emerald-50 px-6 py-5">
            <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-emerald-600" />
            <div>
              <h1 className="text-lg font-semibold text-emerald-950">Credential issued and signed</h1>
              <p className="text-sm text-emerald-800">
                {issued.recipientName}’s {issued.template.name} is live. It was recorded in the transparency
                ledger.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-[11rem_1fr]">
            <QrCode
              value={issued.verifyUrl}
              className="size-44 rounded-lg ring-1 ring-slate-200"
              title="Verification QR code"
            />
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Verification code
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900">{issued.formattedCode}</p>
              </div>
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Verification link
                </p>
                <p className="mt-1 font-mono text-sm break-all text-slate-700">{issued.verifyUrl}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton value={issued.verifyUrl} label="Copy link" />
                <a
                  href={`/v/${issued.code}`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClass('secondary', 'sm')}
                >
                  <ExternalLink className="size-4" /> Public page
                </a>
                <LinkButton to={`/app/credentials/${issued.id}`} variant="secondary" size="sm">
                  Details
                </LinkButton>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
            <Button
              onClick={() => {
                setIssued(null);
                setForm(EMPTY);
                issue.reset();
              }}
            >
              <Stamp className="size-4" /> Issue another
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const validUntil =
    form.validUntil || (template?.validityMonths ? addMonths(today(), template.validityMonths) : null);

  function submit(event: FormEvent) {
    event.preventDefault();
    issue.mutate();
  }

  return (
    <div>
      <PageHeader
        title="Issue a credential"
        description="Signed the moment you press Issue, with a QR code and verification link the recipient can share."
        actions={
          <LinkButton to="/app/issue/bulk" variant="secondary">
            <Upload className="size-4" /> Bulk issue from CSV
          </LinkButton>
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[26rem_1fr]">
        <Card>
          <form onSubmit={submit} className="space-y-5 p-6">
            <Field label="Template">
              {(id) => (
                <Select id={id} value={templateId} onChange={(event) => setChosen(event.target.value)}>
                  {templates.data.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Recipient’s full name" error={errors['recipient.name']}>
              {(id) => (
                <Input
                  id={id}
                  value={form.name}
                  onChange={set('name')}
                  required
                  maxLength={160}
                  autoComplete="off"
                />
              )}
            </Field>
            <Field
              label="E-mail"
              optional
              hint="Stored as a salted hash inside the credential, so it can be matched without being published."
              error={errors['recipient.email']}
            >
              {(id) => (
                <Input id={id} type="email" value={form.email} onChange={set('email')} autoComplete="off" />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Student / learner ID" optional error={errors['recipient.learnerId']}>
                {(id) => <Input id={id} value={form.learnerId} onChange={set('learnerId')} maxLength={80} />}
              </Field>
              <Field label="Result or grade" optional error={errors['recipient.grade']}>
                {(id) => (
                  <Input
                    id={id}
                    value={form.grade}
                    onChange={set('grade')}
                    maxLength={80}
                    placeholder="CGPA 3.80 / 4.00"
                  />
                )}
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Completed on" optional error={errors['recipient.completedOn']}>
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    value={form.completedOn}
                    onChange={set('completedOn')}
                    max={today()}
                  />
                )}
              </Field>
              <Field
                label="Valid until"
                optional
                hint={
                  template?.validityMonths && !form.validUntil
                    ? `Defaults to ${template.validityMonths} months from issue`
                    : undefined
                }
                error={errors['recipient.validUntil']}
              >
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    value={form.validUntil}
                    onChange={set('validUntil')}
                    min={today()}
                  />
                )}
              </Field>
            </div>
            {issue.isError && !Object.keys(errors).length && (
              <Alert tone="error">{errorMessage(issue.error)}</Alert>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={issue.isPending}
              disabled={!form.name.trim()}
            >
              <Stamp className="size-4" /> Sign and issue
            </Button>
            <p className="text-center text-xs text-slate-500">
              Issuing many?{' '}
              <Link to="/app/issue/bulk" className="font-medium text-navy-700 hover:underline">
                Upload a CSV
              </Link>{' '}
              or use the{' '}
              <a href="/docs" className="font-medium text-navy-700 hover:underline">
                API
              </a>
              .
            </p>
          </form>
        </Card>

        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm font-medium text-slate-500">
            <FileStack className="size-4" /> Live preview · {achievementLabel(template?.achievementType)}
          </p>
          {template && (
            <Certificate
              design={template.design}
              issuer={{ name: organization?.name ?? '', logoUrl: organization?.logoUrl }}
              recipientName={form.name || 'Recipient name'}
              title={template.name}
              achievementType={template.achievementType}
              description={template.description}
              grade={form.grade || null}
              learnerId={form.learnerId || null}
              completedOn={form.completedOn || null}
              issuedOn={today()}
              validUntil={validUntil}
              code="XXXX-XXXX-XXXX"
              verifyUrl={`${window.location.origin}/v/XXXXXXXXXXXX`}
            />
          )}
          <p className="text-xs text-slate-500">
            The code, QR code and signature are created when you issue.
          </p>
        </div>
      </div>
    </div>
  );
}
