import { Archive, LayoutTemplate, Pencil, Plus, Stamp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Certificate } from '../../components/Certificate';
import { Badge, Card, EmptyState, LinkButton, Loading, PageHeader } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { achievementLabel, plural } from '../../lib/format';
import { useTemplates } from '../../lib/hooks';

export function Templates() {
  const { organization, can } = useAuth();
  const [showArchived, setShowArchived] = useState(false);
  const templates = useTemplates(true);
  const editor = can('admin', 'issuer');

  if (templates.isPending) return <Loading />;
  const all = templates.data ?? [];
  const visible = all.filter((template) => showArchived || !template.archived);
  const archivedCount = all.filter((template) => template.archived).length;

  return (
    <div>
      <PageHeader
        title="Templates"
        description="One template per programme or course: what its credentials certify, and how the certificate looks."
        actions={
          editor && (
            <LinkButton to="/app/templates/new">
              <Plus className="size-4" /> New template
            </LinkButton>
          )
        }
      />
      {archivedCount > 0 && (
        <label className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.target.checked)}
            className="size-4 rounded border-slate-300"
          />
          Show {plural(archivedCount, 'archived template')}
        </label>
      )}
      {visible.length === 0 ? (
        <EmptyState
          icon={<LayoutTemplate className="size-6" />}
          title="No templates yet"
          description="Create a template for a degree, a professional certification or a training course. You can issue from it straight away."
          action={
            editor && (
              <LinkButton to="/app/templates/new">
                <Plus className="size-4" /> New template
              </LinkButton>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 2xl:grid-cols-3">
          {visible.map((template) => (
            <Card key={template.id} className={template.archived ? 'opacity-70' : undefined}>
              <Link
                to={`/app/templates/${template.id}`}
                className="block border-b border-slate-100 bg-slate-50 p-4"
                tabIndex={-1}
              >
                <div className="pointer-events-none">
                  <Certificate
                    design={template.design}
                    issuer={{ name: organization?.name ?? '', logoUrl: organization?.logoUrl }}
                    recipientName="Recipient name"
                    title={template.name}
                    achievementType={template.achievementType}
                    issuedOn={new Date().toISOString()}
                    code="XXXX-XXXX-XXXX"
                    verifyUrl={`${window.location.origin}/v/XXXXXXXXXXXX`}
                  />
                </div>
              </Link>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-slate-900">{template.name}</h2>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {achievementLabel(template.achievementType)}
                      {template.validityMonths
                        ? ` · valid ${template.validityMonths} months`
                        : ' · no expiry'}
                    </p>
                  </div>
                  {template.archived ? (
                    <Badge>
                      <Archive className="size-3" /> Archived
                    </Badge>
                  ) : (
                    <Badge tone="blue">{plural(template.credentialsIssued, 'issued', 'issued')}</Badge>
                  )}
                </div>
                <div className="mt-4 flex gap-2">
                  <LinkButton to={`/app/templates/${template.id}`} variant="secondary" size="sm">
                    <Pencil className="size-3.5" /> {editor ? 'Edit' : 'View'}
                  </LinkButton>
                  {editor && !template.archived && (
                    <LinkButton to={`/app/issue?template=${template.id}`} variant="secondary" size="sm">
                      <Stamp className="size-3.5" /> Issue
                    </LinkButton>
                  )}
                  {template.credentialsIssued > 0 && (
                    <LinkButton to={`/app/credentials?template=${template.id}`} variant="ghost" size="sm">
                      Credentials
                    </LinkButton>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
