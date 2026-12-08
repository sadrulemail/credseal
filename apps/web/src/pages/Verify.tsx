import {
  normalizeCode,
  summarizeCredential,
  verifyCredential,
  type JsonObject,
  type VerificationReport,
} from '@credseal/core';
import { FileJson, Keyboard, Lock, QrCode, ScanLine, Upload } from 'lucide-react';
import { useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Certificate } from '../components/Certificate';
import { codeFromScan } from '../lib/share';
import { QrScanner } from '../components/QrScanner';
import { Alert, Button, Card, CardHeader, Input, Tabs, Textarea } from '../components/ui';
import { CheckList, VerdictBanner } from '../components/Verdict';
import { browserVerifier } from '../lib/verify';

type Mode = 'code' | 'scan' | 'file';

export function Verify() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('code');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [pasted, setPasted] = useState('');
  const [result, setResult] = useState<{ report: VerificationReport; credential: JsonObject } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [dragging, setDragging] = useState(false);

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeCode(code);
    if (!normalized)
      return setCodeError('Check the code for typos. Codes have 12 characters, like 7K2M-9QXD-4TPA.');
    navigate(`/v/${normalized}?via=code`);
  };

  const checkDocument = async (text: string) => {
    setFileError(null);
    setResult(null);
    let credential: unknown;
    try {
      credential = JSON.parse(text);
    } catch {
      return setFileError(
        'This file is not JSON. Upload the .json credential file you downloaded, not the PDF.',
      );
    }
    setChecking(true);
    try {
      const report = await verifyCredential(credential, browserVerifier());
      setResult({ report, credential: credential as JsonObject });
    } finally {
      setChecking(false);
    }
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1024 * 1024)
      return setFileError('This file is larger than 1 MB: it is not a credential file.');
    await checkDocument(await file.text());
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void readFile(event.dataTransfer.files[0]);
  };

  const summary = result ? summarizeCredential(result.credential) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
          Verify a certificate
        </h1>
        <p className="mt-3 text-slate-500">
          Free for everyone, no account needed. Scan the QR code on the certificate, type its verification
          code, or upload the credential file the holder shared with you.
        </p>
      </div>

      <Card className="mx-auto mt-10 max-w-2xl p-6">
        <Tabs<Mode>
          value={mode}
          onChange={(next) => {
            setMode(next);
            setScanError(null);
          }}
          tabs={[
            {
              id: 'code',
              label: (
                <span className="inline-flex items-center gap-2">
                  <Keyboard className="size-4" /> Enter code
                </span>
              ),
            },
            {
              id: 'scan',
              label: (
                <span className="inline-flex items-center gap-2">
                  <ScanLine className="size-4" /> Scan QR
                </span>
              ),
            },
            {
              id: 'file',
              label: (
                <span className="inline-flex items-center gap-2">
                  <FileJson className="size-4" /> Upload file
                </span>
              ),
            },
          ]}
        />

        {mode === 'code' && (
          <form onSubmit={submitCode}>
            <label htmlFor="code" className="text-sm font-medium text-slate-700">
              Verification code
            </label>
            <div className="mt-2 flex gap-2">
              <Input
                id="code"
                autoFocus
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setCodeError(null);
                }}
                placeholder="7K2M-9QXD-4TPA"
                autoComplete="off"
                spellCheck={false}
                className="h-12 font-mono text-lg tracking-wider uppercase"
              />
              <Button type="submit" size="lg">
                Verify
              </Button>
            </div>
            {codeError ? (
              <p className="mt-2 text-sm text-red-600">{codeError}</p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Printed next to the QR code. Letters O and I are read as 0 and 1.
              </p>
            )}
          </form>
        )}

        {mode === 'scan' && (
          <div className="mx-auto max-w-sm">
            <QrScanner
              onResult={(text) => {
                const scanned = codeFromScan(text);
                if (scanned) navigate(`/v/${scanned}?via=qr`);
                else setScanError('This QR code is not a CredSeal certificate code.');
              }}
            />
            {scanError && (
              <Alert tone="error" className="mt-3">
                {scanError}
              </Alert>
            )}
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <QrCode className="size-3.5" /> Point your camera at the QR code on the certificate.
            </p>
          </div>
        )}

        {mode === 'file' && (
          <div>
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${dragging ? 'border-emerald-500 bg-emerald-50' : 'border-slate-300 hover:border-slate-400'}`}
            >
              <Upload className="size-8 text-slate-400" />
              <span className="mt-3 text-sm font-medium text-slate-900">
                Drop a credential file (.json), or click to choose
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Any W3C Verifiable Credential signed with eddsa-jcs-2022
              </span>
              <input
                type="file"
                accept=".json,application/json,application/ld+json"
                className="sr-only"
                onChange={(event) => void readFile(event.target.files?.[0])}
              />
            </label>
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-slate-600">
                Or paste the JSON
              </summary>
              <Textarea
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                rows={6}
                className="mt-2 font-mono text-xs"
                placeholder='{"@context": ["https://www.w3.org/ns/credentials/v2", …'
              />
              <Button
                className="mt-2"
                variant="secondary"
                disabled={!pasted.trim()}
                loading={checking}
                onClick={() => void checkDocument(pasted)}
              >
                Verify pasted credential
              </Button>
            </details>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="size-3.5" /> Checked in your browser: the file never leaves your device.
            </p>
            {fileError && (
              <Alert tone="error" className="mt-4">
                {fileError}
              </Alert>
            )}
          </div>
        )}
      </Card>

      {result && (
        <div className="mt-10 space-y-6">
          <VerdictBanner report={result.report} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
            {summary && (
              <Certificate
                design={{ layout: 'classic', accent: '#1e3a8a', signatories: [] }}
                issuer={{ name: summary.issuer.name ?? summary.issuer.id, logoUrl: summary.issuer.image }}
                recipientName={summary.recipient.name ?? 'Unnamed recipient'}
                title={summary.title}
                achievementType={summary.achievement.type ?? ''}
                description={summary.achievement.description}
                grade={summary.grade}
                learnerId={summary.recipient.learnerId}
                completedOn={summary.completedOn}
                issuedOn={summary.validFrom ?? ''}
                validUntil={summary.validUntil}
                code={summary.id?.split('/').pop() ?? '—'}
                verifyUrl={summary.id ?? window.location.href}
                fingerprint={result.report.fingerprint}
                revoked={result.report.verdict === 'revoked'}
              />
            )}
            <Card>
              <CardHeader title="Checks" description="Run locally against the issuer’s published keys" />
              <CheckList checks={result.report.checks} />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
