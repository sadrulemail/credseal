import { ACHIEVEMENT_TYPES } from '@credseal/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, ArrowLeft, Check, Plus, Save, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Certificate } from '../../components/Certificate';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  cn,
  Field,
  fieldErrors,
  Input,
  Loading,
  PageHeader,
  Select,
  Textarea,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { CertificateDesign, Template } from '../../lib/types';

const LAYOUTS: { id: CertificateDesign['layout']; name: string; description: string }[] = [
  {
    id: 'classic',
    name: 'Classic',
    description: 'Serif type, ornamental border and seal. For degrees and diplomas.',
  },
  {
    id: 'modern',
    name: 'Modern',
    description: 'Bold side band in your colour. For professional certifications.',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Clean and typographic. For courses and micro-credentials.',
  },
];

const ACCENTS = ['#1e3a8a', '#7f1d1d', '#0f766e', '#4338ca', '#b45309', '#166534', '#9d174d', '#0f172a'];

interface Draft {
  name: string;
  achievementType: string;
  description: string;
  criteria: string;
  fieldOfStudy: string;
  credits: string;
  validityMonths: string;
  design: CertificateDesign;
}

const NEW_TEMPLATE: Draft = {
  name: '',
  achievementType: 'Certificate',
  description: '',
  criteria: '',
  fieldOfStudy: '',
  credits: '',
  validityMonths: '',
  design: { layout: 'classic', accent: '#1e3a8a', signatories: [{ name: '', title: '' }], footer: '' },
};

function toDraft(template: Template): Draft {
  return {
    name: template.name,
    achievementType: template.achievementType,
    description: template.description,
    criteria: template.criteria ?? '',
    fieldOfStudy: template.fieldOfStudy ?? '',
    credits: template.credits === null ? '' : String(template.credits),
    validityMonths: template.validityMonths === null ? '' : String(template.validityMonths),
    design: { ...template.design, footer: template.design.footer ?? '' },
  };
}

export function TemplateEditor() {
  const { id } = useParams();
  const query = useQuery({
    queryKey: ['template', id],
    queryFn: () => api<Template>(`/v1/templates/${id}`),
    enabled: Boolean(id),
  });
  if (id && query.isPending) return <Loading />;
  if (id && query.isError) return <Alert tone="error">{errorMessage(query.error)}</Alert>;
  return <Editor key={id ?? 'new'} template={id ? query.data! : null} />;
}

function Editor({ template }: { template: Template | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { organization, can } = useAuth();
  const readOnly = !can('admin', 'issuer');
  const [draft, setDraft] = useState<Draft>(template ? toDraft(template) : NEW_TEMPLATE);
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<Draft>) => {
    setSaved(false);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const updateDesign = (patch: Partial<CertificateDesign>) =>
    update({ design: { ...draft.design, ...patch } });
  const signatories = draft.design.signatories;

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['templates'] }),
      queryClient.invalidateQueries({ queryKey: ['template'] }),
    ]);

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: draft.name,
        achievementType: draft.achievementType,
        description: draft.description,
        criteria: draft.criteria || null,
        fieldOfStudy: draft.fieldOfStudy || null,
        credits: draft.credits === '' ? null : Number(draft.credits),
        validityMonths: draft.validityMonths === '' ? null : Number(draft.validityMonths),
        design: {
          ...draft.design,
          signatories: signatories.filter((person) => person.name.trim() || person.title.trim()),
          footer: draft.design.footer?.trim() || undefined,
        },
      };
      return template
        ? api<Template>(`/v1/templates/${template.id}`, { method: 'PUT', body })
        : api<Template>('/v1/templates', { body });
    },
    onSuccess: async (result) => {
      await invalidate();
      setSaved(true);
      if (!template) navigate(`/app/templates/${result.id}`, { replace: true });
    },
  });
  const archive = useMutation({
    mutationFn: (archived: boolean) =>
      api<Template>(`/v1/templates/${template!.id}/archive`, { body: { archived } }),
    onSuccess: invalidate,
  });
  const errors = fieldErrors(save.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <div>
      <PageHeader
        back={
          <Link
            to="/app/templates"
            className="mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="size-4" /> Templates
          </Link>
        }
        title={template ? template.name : 'New template'}
        description={
          template
            ? `${template.credentialsIssued.toLocaleString('en')} issued. Changes apply to credentials issued from now on; issued ones keep their signed content.`
            : 'Describe the achievement once. Every credential issued from this template carries it.'
        }
        actions={
          template &&
          !readOnly &&
          (template.archived ? (
            <Button variant="secondary" loading={archive.isPending} onClick={() => archive.mutate(false)}>
              <ArchiveRestore className="size-4" /> Restore
            </Button>
          ) : (
            <Button variant="secondary" loading={archive.isPending} onClick={() => archive.mutate(true)}>
              <Archive className="size-4" /> Archive
            </Button>
          ))
        }
      />
      {template?.archived && (
        <Alert tone="info" className="mb-6">
          This template is archived: it can’t be used for new credentials. Credentials already issued stay
          valid.
        </Alert>
      )}

      <form onSubmit={submit} className="grid grid-cols-1 gap-6 xl:grid-cols-[30rem_1fr]">
        <fieldset disabled={readOnly} className="space-y-6">
          <Card>
            <CardHeader
              title="Achievement"
              description="Embedded in every credential as an Open Badges 3.0 Achievement."
            />
            <div className="space-y-4 p-5">
              <Field label="Title" error={errors.name}>
                {(fieldId) => (
                  <Input
                    id={fieldId}
                    value={draft.name}
                    onChange={(event) => update({ name: event.target.value })}
                    required
                    minLength={2}
                    maxLength={160}
                    placeholder="Bachelor of Science in Computer Science and Engineering"
                  />
                )}
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Type">
                  {(fieldId) => (
                    <Select
                      id={fieldId}
                      value={draft.achievementType}
                      onChange={(event) => update({ achievementType: event.target.value })}
                    >
                      {Object.entries(ACHIEVEMENT_TYPES).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Field of study" optional error={errors.fieldOfStudy}>
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      value={draft.fieldOfStudy}
                      onChange={(event) => update({ fieldOfStudy: event.target.value })}
                      maxLength={160}
                    />
                  )}
                </Field>
              </div>
              <Field
                label="Description"
                hint="Shown on the certificate and the verification page."
                error={errors.description}
              >
                {(fieldId) => (
                  <Textarea
                    id={fieldId}
                    rows={3}
                    value={draft.description}
                    onChange={(event) => update({ description: event.target.value })}
                    required
                    minLength={2}
                    maxLength={2000}
                  />
                )}
              </Field>
              <Field
                label="Criteria"
                optional
                hint="What the recipient had to do to earn it."
                error={errors.criteria}
              >
                {(fieldId) => (
                  <Textarea
                    id={fieldId}
                    rows={3}
                    value={draft.criteria}
                    onChange={(event) => update({ criteria: event.target.value })}
                    maxLength={4000}
                  />
                )}
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Credits" optional error={errors.credits}>
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      type="number"
                      min={0}
                      max={1000}
                      step="0.5"
                      value={draft.credits}
                      onChange={(event) => update({ credits: event.target.value })}
                    />
                  )}
                </Field>
                <Field
                  label="Valid for (months)"
                  optional
                  hint="Empty means no expiry."
                  error={errors.validityMonths}
                >
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      type="number"
                      min={1}
                      max={600}
                      step={1}
                      value={draft.validityMonths}
                      onChange={(event) => update({ validityMonths: event.target.value })}
                    />
                  )}
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Certificate design" />
            <div className="space-y-5 p-5">
              <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Layout">
                {LAYOUTS.map((layout) => (
                  <button
                    key={layout.id}
                    type="button"
                    role="radio"
                    aria-checked={draft.design.layout === layout.id}
                    onClick={() => updateDesign({ layout: layout.id })}
                    className={cn(
                      'rounded-lg p-3 text-left ring-1 transition',
                      draft.design.layout === layout.id
                        ? 'bg-navy-50 ring-2 ring-navy-600'
                        : 'ring-slate-200 hover:ring-slate-300',
                    )}
                  >
                    <span className="flex items-center justify-between text-sm font-semibold text-slate-900">
                      {layout.name}
                      {draft.design.layout === layout.id && <Check className="size-4 text-navy-700" />}
                    </span>
                    <span className="mt-1 block text-xs leading-snug text-slate-500">
                      {layout.description}
                    </span>
                  </button>
                ))}
              </div>
              <Field label="Accent colour" error={errors['design.accent']}>
                {(fieldId) => (
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENTS.map((accent) => (
                      <button
                        key={accent}
                        type="button"
                        aria-label={`Use ${accent}`}
                        onClick={() => updateDesign({ accent })}
                        className={cn(
                          'size-8 rounded-full ring-offset-2 transition',
                          draft.design.accent.toLowerCase() === accent
                            ? 'ring-2 ring-slate-900'
                            : 'hover:scale-110',
                        )}
                        style={{ backgroundColor: accent }}
                      />
                    ))}
                    <input
                      id={fieldId}
                      type="color"
                      value={draft.design.accent}
                      onChange={(event) => updateDesign({ accent: event.target.value })}
                      className="size-8 cursor-pointer rounded border border-slate-300"
                      aria-label="Custom colour"
                    />
                  </div>
                )}
              </Field>
              <div>
                <p className="mb-2 text-sm font-medium text-slate-800">Signatories</p>
                <div className="space-y-2">
                  {signatories.map((person, index) => (
                    <div key={index} className="flex gap-2">
                      <Input
                        aria-label={`Signatory ${index + 1} name`}
                        placeholder="Name"
                        value={person.name}
                        maxLength={80}
                        onChange={(event) =>
                          updateDesign({
                            signatories: signatories.map((item, i) =>
                              i === index ? { ...item, name: event.target.value } : item,
                            ),
                          })
                        }
                      />
                      <Input
                        aria-label={`Signatory ${index + 1} title`}
                        placeholder="Title, e.g. Registrar"
                        value={person.title}
                        maxLength={80}
                        onChange={(event) =>
                          updateDesign({
                            signatories: signatories.map((item, i) =>
                              i === index ? { ...item, title: event.target.value } : item,
                            ),
                          })
                        }
                      />
                      <Button
                        variant="ghost"
                        aria-label={`Remove signatory ${index + 1}`}
                        onClick={() =>
                          updateDesign({ signatories: signatories.filter((_, i) => i !== index) })
                        }
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                {signatories.length < 3 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    onClick={() => updateDesign({ signatories: [...signatories, { name: '', title: '' }] })}
                  >
                    <Plus className="size-4" /> Add signatory
                  </Button>
                )}
                {errors['design.signatories.0.name'] && (
                  <p className="mt-1 text-sm text-red-600">Each signatory needs a name and a title.</p>
                )}
              </div>
              <Field
                label="Footer"
                optional
                hint="For example an accreditation statement."
                error={errors['design.footer']}
              >
                {(fieldId) => (
                  <Input
                    id={fieldId}
                    value={draft.design.footer ?? ''}
                    onChange={(event) => updateDesign({ footer: event.target.value })}
                    maxLength={200}
                  />
                )}
              </Field>
            </div>
          </Card>

          {!readOnly && (
            <div className="flex items-center gap-3">
              <Button type="submit" size="lg" loading={save.isPending}>
                <Save className="size-4" /> {template ? 'Save changes' : 'Create template'}
              </Button>
              {saved && !save.isPending && (
                <span className="flex items-center gap-1 text-sm text-emerald-700">
                  <Check className="size-4" /> Saved
                </span>
              )}
            </div>
          )}
          {save.isError && <Alert tone="error">{errorMessage(save.error)}</Alert>}
        </fieldset>

        <div className="space-y-3 xl:sticky xl:top-6 xl:self-start">
          <p className="text-sm font-medium text-slate-500">Live preview</p>
          <Certificate
            design={{
              ...draft.design,
              signatories: signatories.filter((person) => person.name || person.title),
            }}
            issuer={{ name: organization?.name ?? '', logoUrl: organization?.logoUrl }}
            recipientName="Ayesha Rahman"
            title={draft.name || 'Credential title'}
            achievementType={draft.achievementType}
            description={draft.description}
            grade="CGPA 3.91 / 4.00"
            learnerId="NBU-2022-0042"
            completedOn={new Date().toISOString().slice(0, 10)}
            issuedOn={new Date().toISOString()}
            validUntil={null}
            code="XXXX-XXXX-XXXX"
            verifyUrl={`${window.location.origin}/v/XXXXXXXXXXXX`}
          />
        </div>
      </form>
    </div>
  );
}
