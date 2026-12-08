import { useQuery } from '@tanstack/react-query';
import { Building2, ExternalLink, Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Badge, Card, EmptyState, Input, Loading } from '../components/ui';
import { api } from '../lib/api';
import { formatDate, ORG_KIND_LABELS, plural } from '../lib/format';
import type { DirectoryIssuer } from '../lib/types';

export function Directory() {
  const [filter, setFilter] = useState('');
  const query = useQuery({
    queryKey: ['directory'],
    queryFn: () => api<DirectoryIssuer[]>('/v1/issuers', { auth: false }),
  });
  const issuers = (query.data ?? []).filter((issuer) =>
    `${issuer.name} ${issuer.country ?? ''} ${issuer.accreditation ?? ''}`
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Verified issuers</h1>
          <p className="mt-2 max-w-2xl text-slate-500">
            Every institution here was checked by the CredSeal trust team before it could issue credentials.
            Each publishes its signing keys at its own DID.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute top-2.5 left-3 size-5 text-slate-400" />
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Search issuers"
            className="pl-10"
          />
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : issuers.length === 0 ? (
        <Card className="mt-8">
          <EmptyState
            icon={<Building2 className="size-6" />}
            title="No issuers found"
            description="Try another search."
          />
        </Card>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {issuers.map((issuer) => (
            <Card key={issuer.slug} className="flex flex-col p-5">
              <div className="flex items-start gap-3">
                {issuer.logoUrl ? (
                  <img
                    src={issuer.logoUrl}
                    alt=""
                    className="size-12 rounded-lg object-contain ring-1 ring-slate-200"
                  />
                ) : (
                  <div className="flex size-12 items-center justify-center rounded-lg bg-navy-50 text-lg font-semibold text-navy-700">
                    {issuer.name.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{issuer.name}</p>
                  <p className="text-sm text-slate-500">
                    {ORG_KIND_LABELS[issuer.kind]}
                    {issuer.country ? ` · ${issuer.country}` : ''}
                  </p>
                </div>
              </div>
              {issuer.accreditation && <p className="mt-3 text-sm text-slate-600">{issuer.accreditation}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Badge tone="green">
                  <ShieldCheck className="size-3" /> Verified{' '}
                  {issuer.verifiedSince ? formatDate(issuer.verifiedSince, 'short') : ''}
                </Badge>
                <Badge>{plural(issuer.credentialsIssued, 'credential')}</Badge>
              </div>
              <p className="mt-4 truncate font-mono text-xs text-slate-400" title={issuer.did}>
                {issuer.did}
              </p>
              {issuer.website && (
                <a
                  href={issuer.website}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-medium text-navy-700 hover:underline"
                >
                  {issuer.website.replace(/^https?:\/\//, '')} <ExternalLink className="size-3" />
                </a>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
