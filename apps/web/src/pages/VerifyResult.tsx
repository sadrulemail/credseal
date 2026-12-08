import { useQuery } from '@tanstack/react-query';
import { summarizeCredential, verifyCredential, type VerificationReport } from '@credseal/core';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileJson,
  BadgePlus,
  Printer,
  ScrollText,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Certificate } from '../components/Certificate';
import { Alert, Badge, buttonClass, Button, Card, CardHeader, CopyButton, Loading } from '../components/ui';
import { CheckList, VerdictBanner } from '../components/Verdict';
import { api, ApiError, saveBlob } from '../lib/api';
import { achievementLabel, formatDate, formatDateTime, shortHash } from '../lib/format';
import { linkedInUrl, safeFileName } from '../lib/share';
import type { CodeVerification } from '../lib/types';
import { browserVerifier } from '../lib/verify';

/** Re-runs the whole verification in the browser, against the issuer's published keys and status list. */
function useIndependentCheck(data: CodeVerification | undefined) {
  const [report, setReport] = useState<VerificationReport | null>(null);
  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    void verifyCredential(data.credential, browserVerifier()).then((result) => {
      if (!cancelled) setReport(result);
    });
    return () => {
      cancelled = true;
    };
  }, [data]);
  return report;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-3 px-5 py-2.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 font-medium break-words text-slate-900">{children}</dd>
    </div>
  );
}

const LEDGER_LABELS: Record<string, string> = {
  'credential.issued': 'Issued and signed',
  'credential.revoked': 'Revoked',
  'credential.resigned': 'Re-signed with a new key',
};

export function VerifyResult() {
  const { code = '' } = useParams();
  const [params] = useSearchParams();
  const via = params.get('via') ?? 'link';
  const query = useQuery({
    queryKey: ['verify', code],
    queryFn: () =>
      api<CodeVerification>(
        `/v1/verify/${encodeURIComponent(code)}?via=${via === 'qr' || via === 'code' ? via : 'link'}`,
        { auth: false },
      ),
    staleTime: Infinity,
  });
  const independent = useIndependentCheck(query.data);

  if (query.isPending) return <Loading label="Checking the signature, issuer and revocation status…" />;

  if (query.isError) {
    const error = query.error;
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 400);
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-50 text-red-600">
          <XCircle className="size-7" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-slate-900">
          {notFound ? 'No certificate with this code' : 'Verification is unavailable'}
        </h1>
        <p className="mt-2 text-slate-500">
          {notFound
            ? `${error.message} If you typed it, check each character. If the certificate shows this code, treat it as not genuine.`
            : error.message}
        </p>
        <Link to="/verify" className={buttonClass('primary', 'md', 'mt-6')}>
          Try another code
        </Link>
      </div>
    );
  }

  const data = query.data;
  const summary = summarizeCredential(data.credential)!;
  const verifyUrl = summary.id ?? window.location.href.split('?')[0]!;
  const fileName = safeFileName(`${summary.recipient.name ?? 'credential'}-${data.code}`);
  const trust = data.report.issuerTrust;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link
        to="/verify"
        className="no-print mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="size-4" /> Verify another certificate
      </Link>
      <div className="no-print">
        <VerdictBanner
          report={data.report}
          extra={
            data.revocation && (
              <p className="mt-3 rounded-lg bg-white/15 px-3 py-2 text-sm">
                Revoked on {formatDate(data.revocation.revokedAt)}
                {data.revocation.reason ? ` · Reason: ${data.revocation.reason}` : ''}
              </p>
            )
          }
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.7fr_1fr]">
        {/* The certificate stays in view (below the 4rem sticky header) while the checks column scrolls. */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Certificate
            design={data.design}
            issuer={{ name: data.issuer.name, logoUrl: data.issuer.logoUrl }}
            recipientName={summary.recipient.name ?? ''}
            title={summary.title}
            achievementType={summary.achievement.type ?? ''}
            description={summary.achievement.description}
            grade={summary.grade}
            learnerId={summary.recipient.learnerId}
            completedOn={summary.completedOn}
            issuedOn={summary.validFrom ?? ''}
            validUntil={summary.validUntil}
            code={data.code}
            verifyUrl={verifyUrl}
            fingerprint={data.report.fingerprint}
            revoked={data.report.verdict === 'revoked'}
          />
          <div className="no-print flex flex-wrap gap-2">
            <Button onClick={() => window.print()}>
              <Printer className="size-4" /> Download PDF
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                saveBlob(
                  new Blob([JSON.stringify(data.credential, null, 2)], { type: 'application/json' }),
                  `${fileName}.json`,
                )
              }
            >
              <FileJson className="size-4" /> Download credential (.json)
            </Button>
            {data.report.verdict === 'verified' && (
              <a
                className={buttonClass('secondary')}
                href={linkedInUrl({
                  name: summary.title,
                  organization: data.issuer.name,
                  issued: summary.validFrom ?? new Date().toISOString(),
                  expires: summary.validUntil,
                  url: verifyUrl,
                  id: data.code,
                })}
                target="_blank"
                rel="noreferrer"
              >
                <BadgePlus className="size-4" /> Add to LinkedIn
              </a>
            )}
            <CopyButton value={verifyUrl} label="Copy link" className="h-10 px-4" />
          </div>
        </div>

        <div className="no-print space-y-6">
          <Card>
            <CardHeader title="What we checked" />
            <CheckList checks={data.report.checks} />
            <div className="border-t border-slate-100 px-5 py-3.5 text-sm">
              {independent ? (
                independent.verdict === data.report.verdict ? (
                  <p className="flex items-start gap-2 text-emerald-700">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    Independently re-verified in your browser against the issuer’s published key and status
                    list.
                  </p>
                ) : (
                  <p className="flex items-start gap-2 text-amber-700">
                    <XCircle className="mt-0.5 size-4 shrink-0" />
                    Your browser’s own check gave “{independent.verdict}”. Treat this credential with caution.
                  </p>
                )
              ) : (
                <p className="text-slate-500">Re-verifying in your browser…</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Issuer" />
            <div className="flex items-center gap-3 px-5 pt-4">
              {data.issuer.logoUrl ? (
                <img
                  src={data.issuer.logoUrl}
                  alt=""
                  className="size-11 rounded-lg object-contain ring-1 ring-slate-200"
                />
              ) : (
                <div className="flex size-11 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                  <Building2 className="size-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{data.issuer.name}</p>
                {trust?.status === 'verified' ? (
                  <Badge tone="green">
                    <ShieldCheck className="size-3" /> Verified issuer
                  </Badge>
                ) : trust?.status === 'suspended' ? (
                  <Badge tone="red">Suspended</Badge>
                ) : (
                  <Badge tone="amber">Not yet verified</Badge>
                )}
              </div>
            </div>
            <dl className="mt-2 divide-y divide-slate-100 border-t border-slate-100">
              {trust?.accreditation && <Row label="Accreditation">{trust.accreditation}</Row>}
              {trust?.website && (
                <Row label="Website">
                  <a
                    href={trust.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-navy-700 hover:underline"
                  >
                    {trust.website.replace(/^https?:\/\//, '')} <ExternalLink className="size-3" />
                  </a>
                </Row>
              )}
              <Row label="Identity (DID)">
                <span className="font-mono text-xs">{summary.issuer.id}</span>
              </Row>
            </dl>
          </Card>

          <Card>
            <CardHeader title="Credential" />
            <dl className="divide-y divide-slate-100">
              <Row label="Holder">{summary.recipient.name}</Row>
              <Row label="Type">{achievementLabel(summary.achievement.type)}</Row>
              {summary.achievement.fieldOfStudy && (
                <Row label="Field">{summary.achievement.fieldOfStudy}</Row>
              )}
              {summary.grade && <Row label="Result">{summary.grade}</Row>}
              <Row label="Issued">{formatDate(summary.validFrom)}</Row>
              <Row label="Valid until">
                {summary.validUntil ? formatDate(summary.validUntil) : 'Does not expire'}
              </Row>
              <Row label="Code">
                <span className="font-mono">{data.code}</span>
              </Row>
              <Row label="Fingerprint">
                <span className="font-mono">{data.report.fingerprint}</span>
              </Row>
              {summary.achievement.criteria && <Row label="Criteria">{summary.achievement.criteria}</Row>}
            </dl>
          </Card>

          {data.ledger.length > 0 && (
            <Card>
              <CardHeader
                title="Transparency ledger"
                description="Append-only, hash-chained public record"
                actions={
                  <Link to="/ledger" className="text-sm font-medium text-navy-700 hover:underline">
                    <ScrollText className="mr-1 inline size-4" />
                    View
                  </Link>
                }
              />
              <ol className="space-y-3 px-5 py-4">
                {data.ledger.map((entry) => (
                  <li key={entry.seq} className="flex gap-3 text-sm">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500" />
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">
                        {LEDGER_LABELS[entry.type] ?? entry.type}{' '}
                        <span className="font-normal text-slate-400">#{entry.seq}</span>
                      </p>
                      <p className="text-xs text-slate-500">{formatDateTime(entry.createdAt)}</p>
                      <p className="font-mono text-xs text-slate-400">entry {shortHash(entry.hash, 16)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          <Alert tone="info" title="Comparing with a printed copy?">
            Check that the name, programme, result and dates match exactly. The fingerprint printed on a
            genuine certificate matches the one above.
          </Alert>
          <p className="text-center text-xs text-slate-400">
            <Download className="mr-1 inline size-3" />
            “Download PDF” opens your browser’s print dialog: choose “Save as PDF”.
          </p>
        </div>
      </div>
    </div>
  );
}
