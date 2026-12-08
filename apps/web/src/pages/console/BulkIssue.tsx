import { csvCell } from '@credseal/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  ListChecks,
  Stamp,
} from 'lucide-react';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  LinkButton,
  Loading,
  PageHeader,
  Select,
  Textarea,
  cn,
} from '../../components/ui';
import { api, errorMessage, saveBlob } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { COLUMNS, parseRecipientsCsv, SAMPLE_CSV } from '../../lib/csv-import';
import { formatDate, plural } from '../../lib/format';
import { useTemplates } from '../../lib/hooks';
import { safeFileName } from '../../lib/share';
import type { Credential } from '../../lib/types';

const PREVIEW_ROWS = 100;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

interface BatchResult {
  batchId: string;
  credentials: Credential[];
}

function resultsCsv(credentials: Credential[]): string {
  const header = [
    'name',
    'email',
    'learner_id',
    'grade',
    'verification_code',
    'verification_url',
    'valid_until',
  ];
  const lines = credentials.map((credential) =>
    [
      credential.recipientName,
      credential.recipientEmail,
      credential.learnerId,
      credential.grade,
      credential.formattedCode,
      credential.verifyUrl,
      credential.validUntil?.slice(0, 10),
    ]
      .map(csvCell)
      .join(','),
  );
  return `${[header.join(','), ...lines].join('\r\n')}\r\n`;
}

export function BulkIssue() {
  const { can } = useAuth();
  const templates = useTemplates();
  const queryClient = useQueryClient();
  const meta = useQuery({
    queryKey: ['meta'],
    queryFn: () => api<{ maxBatchSize: number }>('/v1/meta', { auth: false }),
    staleTime: Infinity,
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState('');
  const [batchName, setBatchName] = useState('');
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<BatchResult | null>(null);

  const templateId = chosen || templates.data?.[0]?.id || '';
  const template = templates.data?.find((item) => item.id === templateId);
  const parsed = useMemo(() => (text.trim() ? parseRecipientsCsv(text) : null), [text]);
  const invalid = parsed?.rows.filter((row) => row.errors.length > 0) ?? [];
  const maxBatchSize = meta.data?.maxBatchSize ?? 2000;
  const tooMany = (parsed?.rows.length ?? 0) > maxBatchSize;
  const ready = Boolean(
    parsed && parsed.rows.length > 0 && !parsed.missing.length && !invalid.length && !tooMany,
  );
  const defaultName = template ? `${template.name} — ${formatDate(new Date().toISOString(), 'short')}` : '';

  const issue = useMutation({
    mutationFn: () =>
      api<BatchResult>('/v1/credentials/batch', {
        body: {
          templateId,
          name: batchName.trim() || defaultName,
          source: 'csv',
          recipients: parsed!.rows.map((row) => row.recipient),
        },
      }),
    onSuccess: async (data) => {
      setResult(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await Promise.all(
        ['credentials', 'dashboard', 'templates', 'batches'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });

  async function load(file: File) {
    setFileError(null);
    if (file.size > MAX_FILE_BYTES) {
      setFileError('That file is larger than 5 MB. Split it into smaller batches.');
      return;
    }
    if (!/\.(csv|txt)$/i.test(file.name) && !file.type.includes('csv') && !file.type.startsWith('text/')) {
      setFileError('Choose a CSV file. In Excel or Google Sheets use “Save as / Download → CSV”.');
      return;
    }
    setFileName(file.name);
    setText(await file.text());
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void load(file);
  }

  if (templates.isPending) return <Loading />;
  if (!can('admin', 'issuer')) {
    return (
      <Alert tone="warning">
        Your role can view credentials but not issue them. Ask an administrator for issuer access.
      </Alert>
    );
  }

  if (result) {
    const name = safeFileName(`${batchName.trim() || defaultName}-codes`);
    return (
      <div className="mx-auto max-w-3xl">
        <Card className="overflow-hidden">
          <div className="flex items-start gap-4 border-b border-emerald-100 bg-emerald-50 px-6 py-5">
            <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-emerald-600" />
            <div>
              <h1 className="text-lg font-semibold text-emerald-950">
                {plural(result.credentials.length, 'credential')} issued and signed
              </h1>
              <p className="text-sm text-emerald-800">
                Every credential has its own verification code, QR code and ledger entry. Download the codes
                to hand them to recipients or import them into your student information system.
              </p>
            </div>
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-auto">
            {result.credentials.slice(0, 50).map((credential) => (
              <li key={credential.id} className="flex items-center justify-between px-6 py-2.5 text-sm">
                <span className="truncate text-slate-800">{credential.recipientName}</span>
                <span className="font-mono text-xs text-slate-500">{credential.formattedCode}</span>
              </li>
            ))}
            {result.credentials.length > 50 && (
              <li className="px-6 py-2.5 text-sm text-slate-500">
                …and {result.credentials.length - 50} more in the download
              </li>
            )}
          </ul>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4">
            <Button
              variant="secondary"
              onClick={() => {
                setResult(null);
                setText('');
                setFileName(null);
                setBatchName('');
                issue.reset();
              }}
            >
              New batch
            </Button>
            <LinkButton to={`/app/credentials?batch=${result.batchId}`} variant="secondary">
              <ListChecks className="size-4" /> View batch
            </LinkButton>
            <Button
              onClick={() =>
                saveBlob(new Blob([resultsCsv(result.credentials)], { type: 'text/csv' }), `${name}.csv`)
              }
            >
              <Download className="size-4" /> Download codes (CSV)
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Bulk issue from CSV"
        description="Issue a whole graduating class or training cohort in one signed batch. Nothing is issued unless every row is valid."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="1. Choose a template" />
            <div className="space-y-4 p-5">
              <Field label="Template">
                {(id) => (
                  <Select id={id} value={templateId} onChange={(event) => setChosen(event.target.value)}>
                    {templates.data?.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Batch name" optional hint="Helps you find this batch later.">
                {(id) => (
                  <Input
                    id={id}
                    value={batchName}
                    onChange={(event) => setBatchName(event.target.value)}
                    placeholder={defaultName}
                    maxLength={160}
                  />
                )}
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Columns"
              description="Headers are matched loosely: case, spaces and punctuation are ignored."
            />
            <dl className="divide-y divide-slate-100 text-sm">
              {(Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).map((field) => (
                <div key={field} className="px-5 py-2.5">
                  <dt className="font-medium text-slate-800">
                    {field === 'name'
                      ? 'Name'
                      : field.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}{' '}
                    {field === 'name' ? (
                      <Badge tone="blue">required</Badge>
                    ) : (
                      <span className="text-xs text-slate-400">optional</span>
                    )}
                  </dt>
                  <dd className="mt-0.5 font-mono text-xs text-slate-500">
                    {COLUMNS[field].slice(0, 4).join(', ')}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="border-t border-slate-100 p-4">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() =>
                  saveBlob(new Blob([SAMPLE_CSV], { type: 'text/csv' }), 'credseal-recipients-sample.csv')
                }
              >
                <FileSpreadsheet className="size-4" /> Download sample CSV
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="2. Add recipients"
              description="Drop a CSV file, choose one, or paste rows below."
            />
            <div className="space-y-4 p-5">
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                className={cn(
                  'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
                  dragging ? 'border-navy-500 bg-navy-50' : 'border-slate-300 bg-slate-50',
                )}
              >
                <FileUp className="size-8 text-slate-400" />
                <p className="mt-2 text-sm text-slate-700">
                  {fileName ? (
                    <>
                      Loaded <span className="font-medium">{fileName}</span>
                    </>
                  ) : (
                    'Drag a CSV file here'
                  )}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => fileInput.current?.click()}
                >
                  Choose file
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void load(file);
                    event.target.value = '';
                  }}
                />
              </div>
              {fileError && <Alert tone="error">{fileError}</Alert>}
              <Field label="CSV text">
                {(id) => (
                  <Textarea
                    id={id}
                    rows={6}
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      setFileName(null);
                    }}
                    placeholder={SAMPLE_CSV}
                    className="font-mono text-xs"
                    spellCheck={false}
                  />
                )}
              </Field>
            </div>
          </Card>

          {parsed && (
            <Card>
              <CardHeader
                title="3. Review"
                description={`${plural(parsed.rows.length, 'recipient')} · ${plural(invalid.length, 'row')} with problems`}
                actions={
                  <Button loading={issue.isPending} disabled={!ready} onClick={() => issue.mutate()}>
                    <Stamp className="size-4" /> Sign and issue {parsed.rows.length || ''}
                  </Button>
                }
              />
              <div className="space-y-3 px-5 pt-4">
                {parsed.missing.length > 0 && (
                  <Alert tone="error" title="No name column found">
                    Add a header row with a column called <code>name</code>. Found:{' '}
                    {parsed.headers.join(', ') || 'nothing'}.
                  </Alert>
                )}
                {tooMany && (
                  <Alert tone="error">
                    A batch can hold at most {maxBatchSize.toLocaleString('en')} recipients. Split the file.
                  </Alert>
                )}
                {invalid.length > 0 && (
                  <Alert tone="warning" title="Fix these rows, then paste or upload again">
                    Nothing is issued until every row is valid, so a batch never goes out half-done.
                  </Alert>
                )}
                {issue.isError && <Alert tone="error">{errorMessage(issue.error)}</Alert>}
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2 font-medium">Line</th>
                      <th className="px-4 py-2 font-medium">Name</th>
                      <th className="px-4 py-2 font-medium">E-mail</th>
                      <th className="px-4 py-2 font-medium">Learner ID</th>
                      <th className="px-4 py-2 font-medium">Result</th>
                      <th className="px-4 py-2 font-medium">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...invalid, ...parsed.rows.filter((row) => !row.errors.length)]
                      .slice(0, PREVIEW_ROWS)
                      .map((row) => (
                        <tr key={row.line} className={row.errors.length ? 'bg-red-50/60' : undefined}>
                          <td className="px-4 py-2 font-mono text-xs text-slate-400">{row.line}</td>
                          <td className="px-4 py-2">
                            <span className="text-slate-900">{row.recipient.name || '—'}</span>
                            {row.errors.map((error) => (
                              <span
                                key={error}
                                className="mt-0.5 flex items-center gap-1 text-xs text-red-700"
                              >
                                <AlertTriangle className="size-3" /> {error}
                              </span>
                            ))}
                          </td>
                          <td className="px-4 py-2 text-slate-600">{row.recipient.email ?? '—'}</td>
                          <td className="px-4 py-2 text-slate-600">{row.recipient.learnerId ?? '—'}</td>
                          <td className="px-4 py-2 text-slate-600">{row.recipient.grade ?? '—'}</td>
                          <td className="px-4 py-2 text-slate-600">
                            {row.recipient.completedOn ? formatDate(row.recipient.completedOn, 'short') : '—'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {parsed.rows.length > PREVIEW_ROWS && (
                  <p className="px-5 py-3 text-xs text-slate-500">
                    Showing {PREVIEW_ROWS} of {parsed.rows.length.toLocaleString('en')} rows (rows with
                    problems first).
                  </p>
                )}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
