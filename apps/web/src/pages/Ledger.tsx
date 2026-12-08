import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { CheckCircle2, Link2, ScrollText, XCircle } from 'lucide-react';
import { Alert, Badge, Button, Card, CardHeader, Loading } from '../components/ui';
import { api } from '../lib/api';
import { formatDateTime, shortHash } from '../lib/format';
import type { LedgerEntry } from '../lib/types';

const TYPE_TONES: Record<string, 'green' | 'red' | 'blue' | 'amber' | 'violet' | 'slate'> = {
  'credential.issued': 'green',
  'credential.revoked': 'red',
  'credential.resigned': 'violet',
  'key.created': 'blue',
  'key.revoked': 'red',
  'issuer.registered': 'slate',
  'issuer.verified': 'green',
  'issuer.suspended': 'red',
  'issuer.pending': 'amber',
};

export function LedgerPage() {
  const entries = useInfiniteQuery({
    queryKey: ['ledger'],
    queryFn: ({ pageParam }) =>
      api<LedgerEntry[]>(`/v1/ledger?limit=50${pageParam ? `&before=${pageParam}` : ''}`, { auth: false }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.length === 50 ? last.at(-1)!.seq : undefined),
  });
  const check = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; length: number; head: string; brokenAt?: number; reason?: string }>(
        '/v1/ledger/verify',
        {
          auth: false,
        },
      ),
  });
  const rows = entries.data?.pages.flat() ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">Transparency ledger</h1>
          <p className="mt-2 max-w-2xl text-slate-500">
            Every issuance, revocation, key change and issuer decision is appended here. Each entry includes
            the hash of the entry before it, so no record can be edited, deleted or back-dated without
            breaking the chain.
          </p>
        </div>
        <Button onClick={() => check.mutate()} loading={check.isPending}>
          <Link2 className="size-4" /> Verify the whole chain
        </Button>
      </div>

      {check.data && (
        <Alert
          className="mt-6"
          tone={check.data.ok ? 'success' : 'error'}
          title={
            check.data.ok
              ? `Intact: all ${check.data.length.toLocaleString('en')} entries re-computed`
              : `Broken at entry #${check.data.brokenAt}`
          }
        >
          {check.data.ok ? (
            <span className="font-mono text-xs break-all">Head {check.data.head}</span>
          ) : (
            `The chain fails its ${check.data.reason} check from this entry on.`
          )}
        </Alert>
      )}

      <Card className="mt-6 overflow-hidden">
        <CardHeader title="Latest entries" description="Newest first" />
        {entries.isPending ? (
          <Loading />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">#</th>
                  <th className="px-5 py-3 font-medium">Event</th>
                  <th className="px-5 py-3 font-medium">Subject</th>
                  <th className="px-5 py-3 font-medium">Recorded</th>
                  <th className="px-5 py-3 font-medium">Entry hash</th>
                  <th className="px-5 py-3 font-medium">Previous</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((entry) => (
                  <tr key={entry.seq} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-mono text-slate-500 tabular-nums">{entry.seq}</td>
                    <td className="px-5 py-3">
                      <Badge tone={TYPE_TONES[entry.type] ?? 'slate'}>{entry.type}</Badge>
                    </td>
                    <td
                      className="max-w-64 truncate px-5 py-3 font-mono text-xs text-slate-700"
                      title={entry.subject}
                    >
                      {entry.subject.startsWith('did:')
                        ? entry.subject.replace(/^did:web:[^:]+:issuers:/, '')
                        : entry.subject}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-500">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-700" title={entry.hash}>
                      {shortHash(entry.hash, 12)}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-400" title={entry.prevHash}>
                      {shortHash(entry.prevHash, 12)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {entries.hasNextPage && (
          <div className="border-t border-slate-100 p-3 text-center">
            <Button
              variant="ghost"
              onClick={() => void entries.fetchNextPage()}
              loading={entries.isFetchingNextPage}
            >
              Load older entries
            </Button>
          </div>
        )}
      </Card>
      <p className="mt-6 flex items-center gap-2 text-xs text-slate-500">
        <ScrollText className="size-4" /> Recompute any entry yourself: SHA-256 of the RFC 8785 canonical JSON
        of
        {' {seq, type, subject, issuer, payloadHash, createdAt, prevHash}'}.
        {check.data?.ok === false ? (
          <XCircle className="size-4 text-red-500" />
        ) : (
          <CheckCircle2 className="size-4 text-emerald-500" />
        )}
      </p>
    </div>
  );
}
