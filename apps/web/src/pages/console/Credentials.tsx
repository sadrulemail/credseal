import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Award, Download, Search, Stamp } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Button,
  Card,
  EmptyState,
  Input,
  LinkButton,
  Loading,
  PageHeader,
  Pagination,
  Select,
  StatusBadge,
} from '../../components/ui';
import { api, download, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate } from '../../lib/format';
import { useDebounced, useTemplates } from '../../lib/hooks';
import type { Credential, Page } from '../../lib/types';

export function Credentials() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebounced(search);
  const status = params.get('status') ?? '';
  const templateId = params.get('template') ?? '';
  const batchId = params.get('batch') ?? '';
  const page = Number(params.get('page') ?? 1);
  const templates = useTemplates(true);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const filters = new URLSearchParams();
  if (q) filters.set('q', q);
  if (status) filters.set('status', status);
  if (templateId) filters.set('templateId', templateId);
  if (batchId) filters.set('batchId', batchId);

  const query = useQuery({
    queryKey: ['credentials', filters.toString(), page],
    queryFn: () => api<Page<Credential>>(`/v1/credentials?${filters.toString()}&page=${page}&pageSize=25`),
    placeholderData: keepPreviousData,
  });

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  };

  return (
    <div>
      <PageHeader
        title="Credentials"
        description="Every credential your institution has issued. Search by name, e-mail, learner ID or verification code."
        actions={
          <>
            <Button
              variant="secondary"
              loading={exporting}
              onClick={async () => {
                setExporting(true);
                setExportError(null);
                try {
                  await download(
                    `/v1/credentials/export.csv?${filters.toString()}`,
                    `credentials-${new Date().toISOString().slice(0, 10)}.csv`,
                  );
                } catch (error) {
                  setExportError(errorMessage(error));
                } finally {
                  setExporting(false);
                }
              }}
            >
              <Download className="size-4" /> Export CSV
            </Button>
            {can('admin', 'issuer') && (
              <LinkButton to="/app/issue">
                <Stamp className="size-4" /> Issue
              </LinkButton>
            )}
          </>
        }
      />
      {exportError && <p className="mb-4 text-sm text-red-600">{exportError}</p>}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-60 flex-1">
            <Search className="absolute top-2.5 left-3 size-5 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                update('q', event.target.value);
              }}
              placeholder="Search name, e-mail, learner ID or code"
              className="pl-10"
              aria-label="Search credentials"
            />
          </div>
          <Select
            value={status}
            onChange={(event) => update('status', event.target.value)}
            className="w-40"
            aria-label="Status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="revoked">Revoked</option>
          </Select>
          <Select
            value={templateId}
            onChange={(event) => update('template', event.target.value)}
            className="w-64"
            aria-label="Template"
          >
            <option value="">All templates</option>
            {templates.data?.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </Select>
          {batchId && (
            <Button variant="ghost" onClick={() => update('batch', '')}>
              Clear batch filter
            </Button>
          )}
        </div>
        {query.isPending ? (
          <Loading />
        ) : !query.data || query.data.items.length === 0 ? (
          <EmptyState
            icon={<Award className="size-6" />}
            title={q || status || templateId ? 'No matching credentials' : 'No credentials yet'}
            description={
              q || status || templateId
                ? 'Try a different search or filter.'
                : 'Issue your first credential to see it here.'
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Recipient</th>
                    <th className="px-5 py-3 font-medium">Credential</th>
                    <th className="px-5 py-3 font-medium">Code</th>
                    <th className="px-5 py-3 font-medium">Issued</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {query.data.items.map((credential) => (
                    <tr
                      key={credential.id}
                      onClick={() => navigate(`/app/credentials/${credential.id}`)}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">{credential.recipientName}</p>
                        <p className="text-xs text-slate-500">
                          {credential.recipientEmail ?? credential.learnerId ?? '—'}
                        </p>
                      </td>
                      <td className="max-w-72 truncate px-5 py-3 text-slate-600">
                        {credential.template.name}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-600">
                        {credential.formattedCode}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap text-slate-600">
                        {formatDate(credential.validFrom, 'short')}
                      </td>
                      <td className="px-5 py-3">
                        <StatusBadge status={credential.status} />
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600 tabular-nums">
                        {credential.verifications}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={query.data.page}
              pageSize={query.data.pageSize}
              total={query.data.total}
              onPage={(next) => {
                const updated = new URLSearchParams(params);
                updated.set('page', String(next));
                setParams(updated);
              }}
            />
          </>
        )}
      </Card>
    </div>
  );
}
