import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  BookCheck,
  Building2,
  Clock,
  ExternalLink,
  FileCheck2,
  ScanLine,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Field,
  Loading,
  Modal,
  OrgStatusBadge,
  PageHeader,
  Stat,
  Tabs,
  Textarea,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, ORG_KIND_LABELS, plural } from '../../lib/format';
import type { OrgStatus, ReviewOrganization } from '../../lib/types';

type Filter = 'all' | OrgStatus;

interface Overview {
  verified: number;
  pending: number;
  suspended: number;
  credentials: number;
  verifications: number;
  ledger: number;
}

const DECISIONS: Record<
  OrgStatus,
  { title: string; action: string; body: string; variant: 'success' | 'danger' | 'secondary' }
> = {
  verified: {
    title: 'Verify this issuer?',
    action: 'Verify issuer',
    body: 'They can issue credentials straight away, and verifiers see their credentials as coming from a verified institution. Check the registration number and accreditation against an official source first.',
    variant: 'success',
  },
  suspended: {
    title: 'Suspend this issuer?',
    action: 'Suspend issuer',
    body: 'They can no longer issue, and every credential they issued verifies as “untrusted issuer” until you restore them. Use this for fraud or a lapsed accreditation.',
    variant: 'danger',
  },
  pending: {
    title: 'Return to review?',
    action: 'Return to review',
    body: 'Issuing stops until the issuer is verified again. Their existing credentials verify as untrusted meanwhile.',
    variant: 'secondary',
  },
};

export function Admin() {
  const { platform } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>('pending');
  const [deciding, setDeciding] = useState<{ org: ReviewOrganization; status: OrgStatus } | null>(null);
  const [note, setNote] = useState('');

  const overview = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api<Overview>('/v1/admin/overview'),
    enabled: platform,
  });
  const organizations = useQuery({
    queryKey: ['admin', 'organizations', filter],
    queryFn: () =>
      api<ReviewOrganization[]>(`/v1/admin/organizations${filter === 'all' ? '' : `?status=${filter}`}`),
    enabled: platform,
  });
  const review = useMutation({
    mutationFn: ({ org, status }: { org: ReviewOrganization; status: OrgStatus }) =>
      api(`/v1/admin/organizations/${org.id}/review`, { body: { status, note: note.trim() || undefined } }),
    onSuccess: async () => {
      setDeciding(null);
      await queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  if (!platform) {
    return <Alert tone="warning">Issuer review is available to the platform operator’s staff only.</Alert>;
  }
  if (overview.isPending) return <Loading />;
  const totals = overview.data;

  const open = (org: ReviewOrganization, status: OrgStatus) => {
    setNote('');
    review.reset();
    setDeciding({ org, status });
  };

  return (
    <div>
      <PageHeader
        title="Issuer review"
        description="Only institutions you verify can issue. Every decision is written to the public transparency ledger."
      />
      {totals && (
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          <Stat label="Verified issuers" value={totals.verified} icon={<ShieldCheck className="size-4" />} />
          <Stat label="Awaiting review" value={totals.pending} icon={<Clock className="size-4" />} />
          <Stat label="Suspended" value={totals.suspended} icon={<Ban className="size-4" />} />
          <Stat
            label="Credentials"
            value={totals.credentials.toLocaleString('en')}
            icon={<FileCheck2 className="size-4" />}
          />
          <Stat
            label="Verifications"
            value={totals.verifications.toLocaleString('en')}
            icon={<ScanLine className="size-4" />}
          />
          <Stat
            label="Ledger entries"
            value={totals.ledger.toLocaleString('en')}
            icon={<BookCheck className="size-4" />}
            hint={
              <Link to="/ledger" className="text-navy-700 hover:underline">
                Audit the chain
              </Link>
            }
          />
        </div>
      )}

      <Tabs<Filter>
        tabs={[
          { id: 'pending', label: `Awaiting review${totals?.pending ? ` (${totals.pending})` : ''}` },
          { id: 'verified', label: 'Verified' },
          { id: 'suspended', label: 'Suspended' },
          { id: 'all', label: 'All' },
        ]}
        value={filter}
        onChange={setFilter}
      />

      <div className="mt-6 space-y-4">
        {organizations.isPending ? (
          <Loading />
        ) : organizations.data?.length === 0 ? (
          <EmptyState
            icon={<Building2 className="size-6" />}
            title={filter === 'pending' ? 'Nothing to review' : 'No issuers here'}
            description={filter === 'pending' ? 'New registrations appear here for you to check.' : undefined}
          />
        ) : (
          organizations.data?.map((org) => (
            <Card key={org.id}>
              <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="flex min-w-0 gap-4">
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200">
                    {org.logoUrl ? (
                      <img src={org.logoUrl} alt="" className="size-full object-contain p-1" />
                    ) : (
                      <Building2 className="size-5 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                      {org.name} <OrgStatusBadge status={org.status} />
                    </p>
                    <p className="text-sm text-slate-500">
                      {ORG_KIND_LABELS[org.kind]}
                      {org.country && ` · ${org.country}`} · registered {formatDate(org.createdAt, 'short')} ·{' '}
                      {plural(org.members, 'member')} · {plural(org.credentialsIssued, 'credential')} issued
                    </p>
                    <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
                      <dt className="text-slate-500">Registration no.</dt>
                      <dd className="text-slate-800">{org.registrationNumber ?? '—'}</dd>
                      <dt className="text-slate-500">Accreditation</dt>
                      <dd className="text-slate-800">{org.accreditation ?? '—'}</dd>
                      <dt className="text-slate-500">Contact</dt>
                      <dd className="text-slate-800">{org.contactEmail ?? '—'}</dd>
                      <dt className="text-slate-500">Website</dt>
                      <dd>
                        {org.website ? (
                          <a
                            href={org.website}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="inline-flex items-center gap-1 text-navy-700 hover:underline"
                          >
                            {org.website} <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          '—'
                        )}
                      </dd>
                      <dt className="text-slate-500">DID</dt>
                      <dd className="font-mono text-xs break-all text-slate-600">{org.did}</dd>
                    </dl>
                    {org.description && (
                      <p className="mt-3 max-w-2xl text-sm text-slate-600">{org.description}</p>
                    )}
                    {org.reviewNote && (
                      <p className="mt-3 text-sm text-slate-500">
                        Last decision note: <span className="text-slate-700">“{org.reviewNote}”</span>
                        {org.reviewedAt && ` · ${formatDate(org.reviewedAt, 'short')}`}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {org.status !== 'verified' && (
                    <Button variant="success" size="sm" onClick={() => open(org, 'verified')}>
                      <ShieldCheck className="size-4" /> Verify
                    </Button>
                  )}
                  {org.status !== 'suspended' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="text-red-700"
                      onClick={() => open(org, 'suspended')}
                    >
                      <Ban className="size-4" /> Suspend
                    </Button>
                  )}
                  {org.status === 'suspended' && (
                    <Button variant="ghost" size="sm" onClick={() => open(org, 'pending')}>
                      <Undo2 className="size-4" /> Return to review
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      <Modal
        open={Boolean(deciding)}
        onClose={() => setDeciding(null)}
        title={deciding ? DECISIONS[deciding.status].title : ''}
        footer={
          deciding && (
            <>
              <Button variant="secondary" onClick={() => setDeciding(null)}>
                Cancel
              </Button>
              <Button
                variant={DECISIONS[deciding.status].variant}
                loading={review.isPending}
                onClick={() => review.mutate(deciding)}
              >
                {DECISIONS[deciding.status].action}
              </Button>
            </>
          )
        }
      >
        {deciding && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">{deciding.org.name}</span>.{' '}
              {DECISIONS[deciding.status].body}
            </p>
            <Field label="Note" optional hint="Shown to the issuer and kept with the decision.">
              {(id) => (
                <Textarea
                  id={id}
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={500}
                />
              )}
            </Field>
            {review.isError && <Alert tone="error">{errorMessage(review.error)}</Alert>}
          </div>
        )}
      </Modal>
    </div>
  );
}
