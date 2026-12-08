import { credentialFingerprint } from '@credseal/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Ban, Code2, ExternalLink, FileJson, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { Certificate } from '../../components/Certificate';
import {
  Alert,
  Badge,
  Button,
  buttonClass,
  Card,
  CardHeader,
  CopyButton,
  Field,
  Loading,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../../components/ui';
import { api, errorMessage, saveBlob } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import {
  achievementLabel,
  formatDate,
  formatDateTime,
  METHOD_LABELS,
  REVOCATION_REASONS,
  shortHash,
} from '../../lib/format';
import { safeFileName } from '../../lib/share';
import type { CredentialDetail as Detail, Template } from '../../lib/types';

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 px-5 py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-slate-900">{value || '—'}</dd>
    </div>
  );
}

export function CredentialDetail() {
  const { id = '' } = useParams();
  const { can, organization } = useAuth();
  const queryClient = useQueryClient();
  const [revoking, setRevoking] = useState(false);
  const [reason, setReason] = useState('issued_in_error');
  const [note, setNote] = useState('');
  const [showJson, setShowJson] = useState(false);

  const query = useQuery({
    queryKey: ['credential', id],
    queryFn: () => api<Detail>(`/v1/credentials/${id}`),
  });
  const template = useQuery({
    queryKey: ['template', query.data?.template.id],
    queryFn: () => api<Template>(`/v1/templates/${query.data!.template.id}`),
    enabled: Boolean(query.data),
  });
  const revoke = useMutation({
    mutationFn: () => api(`/v1/credentials/${id}/revoke`, { body: { reason, note: note || undefined } }),
    onSuccess: async () => {
      setRevoking(false);
      await queryClient.invalidateQueries({ queryKey: ['credential', id] });
      await queryClient.invalidateQueries({ queryKey: ['credentials'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (query.isPending) return <Loading />;
  if (query.isError) return <Alert tone="error">{errorMessage(query.error)}</Alert>;
  const credential = query.data;

  return (
    <div>
      <PageHeader
        back={
          <Link
            to="/app/credentials"
            className="no-print mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="size-4" /> Credentials
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            {credential.recipientName} <StatusBadge status={credential.status} />
          </span>
        }
        description={credential.template.name}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <a
              href={`/v/${credential.code}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClass('secondary')}
            >
              <ExternalLink className="size-4" /> Public page
            </a>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="size-4" /> Print
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                saveBlob(
                  new Blob([JSON.stringify(credential.document, null, 2)], { type: 'application/json' }),
                  `${safeFileName(`${credential.recipientName}-${credential.formattedCode}`)}.json`,
                )
              }
            >
              <FileJson className="size-4" /> JSON
            </Button>
            {can('admin') && credential.status !== 'revoked' && (
              <Button variant="danger" onClick={() => setRevoking(true)}>
                <Ban className="size-4" /> Revoke
              </Button>
            )}
          </div>
        }
      />

      {credential.status === 'revoked' && (
        <Alert
          tone="error"
          className="no-print mb-6"
          title={`Revoked on ${formatDate(credential.revokedAt)}`}
        >
          {REVOCATION_REASONS[credential.revocationReason ?? ''] ?? 'No reason given'}
          {credential.revocationNote ? `: ${credential.revocationNote}` : ''}. Verifiers see this immediately.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          {template.data && (
            <Certificate
              design={template.data.design}
              issuer={{ name: organization?.name ?? '', logoUrl: organization?.logoUrl }}
              recipientName={credential.recipientName}
              title={credential.template.name}
              achievementType={credential.template.achievementType}
              description={template.data.description}
              grade={credential.grade}
              learnerId={credential.learnerId}
              completedOn={credential.completedOn}
              issuedOn={credential.validFrom}
              validUntil={credential.validUntil}
              code={credential.formattedCode}
              verifyUrl={credential.verifyUrl}
              fingerprint={credentialFingerprint(credential.document)}
              revoked={credential.status === 'revoked'}
            />
          )}
          <Card className="no-print">
            <CardHeader
              title="Signed credential"
              description="W3C VC 2.0 / Open Badges 3.0 with an eddsa-jcs-2022 proof"
              actions={
                <Button variant="ghost" size="sm" onClick={() => setShowJson(!showJson)}>
                  <Code2 className="size-4" /> {showJson ? 'Hide' : 'Show'} JSON
                </Button>
              }
            />
            {showJson && (
              <pre className="max-h-[32rem] overflow-auto bg-navy-950 p-5 font-mono text-xs leading-relaxed text-emerald-100">
                {JSON.stringify(credential.document, null, 2)}
              </pre>
            )}
          </Card>
        </div>

        <div className="no-print space-y-6">
          <Card>
            <CardHeader title="Sharing" />
            <div className="space-y-3 p-5">
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Verification code
                </p>
                <p className="mt-1 font-mono text-xl font-semibold text-slate-900">
                  {credential.formattedCode}
                </p>
              </div>
              <div className="flex gap-2">
                <CopyButton value={credential.verifyUrl} label="Copy verification link" />
                <a
                  href={`/v1/credentials/${credential.code}/qr.svg`}
                  download
                  className={buttonClass('secondary', 'sm')}
                >
                  QR (SVG)
                </a>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Details" />
            <dl className="divide-y divide-slate-100">
              <Row label="E-mail" value={credential.recipientEmail} />
              <Row label="Learner ID" value={credential.learnerId} />
              <Row label="Type" value={achievementLabel(credential.template.achievementType)} />
              <Row label="Result" value={credential.grade} />
              <Row label="Completed" value={credential.completedOn && formatDate(credential.completedOn)} />
              <Row label="Valid from" value={formatDate(credential.validFrom)} />
              <Row
                label="Valid until"
                value={credential.validUntil ? formatDate(credential.validUntil) : 'No expiry'}
              />
              <Row label="Issued by" value={credential.issuedBy} />
              <Row
                label="Batch"
                value={
                  credential.batch && (
                    <Link
                      to={`/app/credentials?batch=${credential.batch.id}`}
                      className="text-navy-700 hover:underline"
                    >
                      {credential.batch.name}
                    </Link>
                  )
                }
              />
              <Row
                label="Signed with"
                value={
                  <span className="font-mono text-xs">
                    {
                      String(
                        (credential.document.proof as { verificationMethod?: string })?.verificationMethod ??
                          '',
                      ).split('#')[1]
                    }
                  </span>
                }
              />
            </dl>
          </Card>
          <Card>
            <CardHeader title="Verification history" description={`${credential.verifications} in total`} />
            {credential.events.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Nobody has verified this credential yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {credential.events.map((event, index) => (
                  <li
                    key={`${event.createdAt}-${index}`}
                    className="flex items-center justify-between px-5 py-2.5 text-sm"
                  >
                    <span className="text-slate-700">{METHOD_LABELS[event.method] ?? event.method}</span>
                    <span className="flex items-center gap-3">
                      <Badge
                        tone={
                          event.verdict === 'verified'
                            ? 'green'
                            : event.verdict === 'invalid'
                              ? 'red'
                              : 'amber'
                        }
                      >
                        {event.verdict === 'invalid' ? 'tampered copy' : event.verdict}
                      </Badge>
                      <span className="text-xs text-slate-400">{formatDateTime(event.createdAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title="Ledger entries" />
            <ul className="divide-y divide-slate-100">
              {credential.ledger.map((entry) => (
                <li key={entry.seq} className="px-5 py-2.5 text-sm">
                  <p className="font-medium text-slate-800">
                    #{entry.seq} {entry.type}
                  </p>
                  <p className="font-mono text-xs text-slate-400">
                    {formatDateTime(entry.createdAt)} · {shortHash(entry.hash, 16)}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <Modal
        open={revoking}
        onClose={() => setRevoking(false)}
        title="Revoke this credential?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevoking(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={revoke.isPending} onClick={() => revoke.mutate()}>
              Revoke permanently
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Alert tone="warning">
            Revocation is permanent and public. Anyone verifying {credential.recipientName}’s credential will
            see it is no longer valid. To correct a mistake, revoke and issue a new one.
          </Alert>
          <Field label="Reason" hint="Shown to verifiers.">
            {(fieldId) => (
              <Select id={fieldId} value={reason} onChange={(event) => setReason(event.target.value)}>
                {Object.entries(REVOCATION_REASONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Internal note" optional hint="Kept in your records only.">
            {(fieldId) => (
              <Textarea
                id={fieldId}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
              />
            )}
          </Field>
          {revoke.isError && <Alert tone="error">{errorMessage(revoke.error)}</Alert>}
        </div>
      </Modal>
    </div>
  );
}
