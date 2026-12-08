import { useQuery } from '@tanstack/react-query';
import { Award, Ban, CheckCircle2, Circle, FileStack, ScanLine, Stamp, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { ActivityChart, Breakdown } from '../../components/Chart';
import {
  Card,
  CardHeader,
  EmptyState,
  LinkButton,
  Loading,
  PageHeader,
  Stat,
  StatusBadge,
} from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, METHOD_LABELS, relativeTime } from '../../lib/format';
import type { Dashboard as DashboardData } from '../../lib/types';

const METHOD_COLORS: Record<string, string> = {
  qr: '#10b981',
  link: '#213a6b',
  code: '#6366f1',
  upload: '#f59e0b',
  api: '#64748b',
};

const VERDICT_COLORS: Record<string, [string, string]> = {
  verified: ['Authentic', '#10b981'],
  revoked: ['Revoked', '#dc2626'],
  expired: ['Expired', '#f59e0b'],
  invalid: ['Tampered or forged', '#7f1d1d'],
  untrusted: ['Untrusted issuer', '#9a3412'],
};

export function Dashboard() {
  const { user, organization, can } = useAuth();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => api<DashboardData>('/v1/dashboard') });
  if (query.isPending || !query.data) return <Loading />;
  const data = query.data;
  const { totals } = data;
  const firstName = user?.name.split(' ')[0] ?? '';

  const checklist = [
    {
      done: Boolean(organization?.website || organization?.hasLogo),
      label: 'Complete your public profile and logo',
      to: '/app/settings',
    },
    { done: totals.templates > 0, label: 'Design your first credential template', to: '/app/templates/new' },
    { done: totals.issued > 0, label: 'Issue your first credential', to: '/app/issue' },
  ];

  return (
    <div>
      <PageHeader
        title={`Welcome back${firstName ? `, ${firstName}` : ''}`}
        description="Issuance and verification activity for your institution over the last 30 days."
        actions={
          can('admin', 'issuer') && (
            <>
              <LinkButton to="/app/issue/bulk" variant="secondary">
                <Upload className="size-4" /> Bulk issue
              </LinkButton>
              <LinkButton to="/app/issue">
                <Stamp className="size-4" /> Issue credential
              </LinkButton>
            </>
          )
        }
      />

      {checklist.some((item) => !item.done) && (
        <Card className="mb-6 p-5">
          <p className="font-semibold text-slate-900">Get started</p>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {checklist.map((item) => (
              <li key={item.label}>
                <Link
                  to={item.to}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm hover:bg-slate-50"
                >
                  {item.done ? (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  ) : (
                    <Circle className="size-4 text-slate-300" />
                  )}
                  <span className={item.done ? 'text-slate-400 line-through' : 'text-slate-700'}>
                    {item.label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Credentials issued"
          value={totals.issued.toLocaleString('en')}
          icon={<Award className="size-5" />}
          hint={`${totals.templates} active templates`}
        />
        <Stat
          label="Active"
          value={totals.active.toLocaleString('en')}
          icon={<CheckCircle2 className="size-5" />}
          hint="Valid and not revoked"
        />
        <Stat
          label="Verifications (30 days)"
          value={totals.verifications30d.toLocaleString('en')}
          icon={<ScanLine className="size-5" />}
          hint={`${totals.verifications.toLocaleString('en')} all time`}
        />
        <Stat
          label="Revoked · Expired"
          value={`${totals.revoked} · ${totals.expired}`}
          icon={<Ban className="size-5" />}
          hint="Withdrawn or past validity"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader title="Activity" description="Credentials issued and verifications per day" />
          <div className="p-5">
            <ActivityChart data={data.daily} />
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="How people verify" />
            <div className="p-5">
              <Breakdown
                items={Object.entries(data.methods).map(([method, value]) => ({
                  label: METHOD_LABELS[method] ?? method,
                  value,
                  color: METHOD_COLORS[method] ?? '#94a3b8',
                }))}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="What they saw" />
            <div className="p-5">
              <Breakdown
                items={Object.entries(data.verdicts).map(([verdict, value]) => ({
                  label: VERDICT_COLORS[verdict]?.[0] ?? verdict,
                  value,
                  color: VERDICT_COLORS[verdict]?.[1] ?? '#94a3b8',
                }))}
              />
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[2fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Recently issued"
            actions={
              <Link to="/app/credentials" className="text-sm font-medium text-navy-700 hover:underline">
                View all
              </Link>
            }
          />
          {data.recent.length === 0 ? (
            <EmptyState
              icon={<Award className="size-6" />}
              title="Nothing issued yet"
              description="Credentials you issue appear here."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recent.map((credential) => (
                <li key={credential.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/credentials/${credential.id}`)}
                    className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-slate-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {credential.recipientName}
                      </p>
                      <p className="truncate text-xs text-slate-500">{credential.template.name}</p>
                    </div>
                    <span className="hidden font-mono text-xs text-slate-500 sm:block">
                      {credential.formattedCode}
                    </span>
                    <StatusBadge status={credential.status} />
                    <span className="hidden w-24 text-right text-xs text-slate-400 md:block">
                      {relativeTime(credential.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Top templates"
            actions={
              <Link to="/app/templates" className="text-sm font-medium text-navy-700 hover:underline">
                Manage
              </Link>
            }
          />
          {data.topTemplates.length === 0 ? (
            <EmptyState
              icon={<FileStack className="size-6" />}
              title="No templates yet"
              action={
                <LinkButton to="/app/templates/new" size="sm">
                  Create template
                </LinkButton>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.topTemplates.map((template) => (
                <li key={template.id} className="px-5 py-3">
                  <p className="truncate text-sm font-medium text-slate-900">{template.name}</p>
                  <p className="text-xs text-slate-500">
                    {template.issued.toLocaleString('en')} issued ·{' '}
                    {template.verifications.toLocaleString('en')} verifications
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            Member since {formatDate(organization?.createdAt, 'short')}
          </p>
        </Card>
      </div>
    </div>
  );
}
