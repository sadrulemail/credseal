import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  ExternalLink,
  ImageUp,
  KeyRound,
  LogOut,
  Plus,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  CopyButton,
  EmptyState,
  Field,
  fieldErrors,
  Input,
  Loading,
  Modal,
  OrgStatusBadge,
  PageHeader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDate, formatDateTime, ORG_KIND_LABELS, relativeTime } from '../../lib/format';
import type {
  ActivityEntry,
  ApiKey,
  Organization,
  Session,
  SigningKey,
  User,
  UserRole,
} from '../../lib/types';

type Tab = 'profile' | 'keys' | 'team' | 'api' | 'activity' | 'account';

export function Settings() {
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const admin = can('admin');
  const tabs: { id: Tab; label: string }[] = [
    { id: 'profile', label: 'Profile' },
    { id: 'keys', label: 'Signing keys' },
    { id: 'team', label: 'Team' },
    ...(admin ? [{ id: 'api' as const, label: 'API keys' }] : []),
    { id: 'activity', label: 'Activity' },
    { id: 'account', label: 'My account' },
  ];
  const requested = params.get('tab');
  const tab = tabs.find((item) => item.id === requested)?.id ?? 'profile';

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Your institution’s public identity, signing keys, people and integrations."
      />
      <Tabs tabs={tabs} value={tab} onChange={(id) => setParams({ tab: id }, { replace: true })} />
      <div className="mt-6">
        {tab === 'profile' && <ProfileTab />}
        {tab === 'keys' && <KeysTab />}
        {tab === 'team' && <TeamTab />}
        {tab === 'api' && <ApiKeysTab />}
        {tab === 'activity' && <ActivityTab />}
        {tab === 'account' && <AccountTab />}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------------------------- */

const LOGO_MAX_BYTES = 300 * 1024;

/** Scales a logo down to at most 512 px and re-encodes it, so typical logos fit the 300 KB limit. */
async function prepareLogo(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a PNG, JPEG or WebP image.');
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9);
  if (Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75) > LOGO_MAX_BYTES) {
    throw new Error('The logo is still larger than 300 KB after resizing. Try a simpler image.');
  }
  return dataUrl;
}

function ProfileTab() {
  const { organization, can } = useAuth();
  const queryClient = useQueryClient();
  const admin = can('admin');
  const [form, setForm] = useState(() => ({
    name: organization?.name ?? '',
    website: organization?.website ?? '',
    contactEmail: organization?.contactEmail ?? '',
    country: organization?.country ?? '',
    accreditation: organization?.accreditation ?? '',
    registrationNumber: organization?.registrationNumber ?? '',
    description: organization?.description ?? '',
  }));
  const [logoError, setLogoError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['me'] });

  const save = useMutation({
    mutationFn: () =>
      api<Organization>('/v1/organization', {
        method: 'PATCH',
        body: Object.fromEntries(
          Object.entries(form).map(([key, value]) => [key, key === 'name' ? value : value || null]),
        ),
      }),
    onSuccess: async () => {
      setSaved(true);
      await refresh();
    },
  });
  const logo = useMutation({
    mutationFn: (dataUrl: string | null) =>
      api<Organization>('/v1/organization/logo', { method: 'PUT', body: { dataUrl } }),
    onSuccess: refresh,
  });
  const errors = fieldErrors(save.error);
  if (!organization) return <Loading />;
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => {
    setSaved(false);
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_24rem]">
      <Card>
        <CardHeader
          title="Public profile"
          description="Shown to everyone who verifies one of your credentials, and in the issuer directory."
        />
        <form onSubmit={submit}>
          <fieldset disabled={!admin} className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
            <Field label="Institution name" error={errors.name} className="sm:col-span-2">
              {(id) => (
                <Input
                  id={id}
                  value={form.name}
                  onChange={set('name')}
                  required
                  minLength={2}
                  maxLength={160}
                />
              )}
            </Field>
            <Field label="Website" optional error={errors.website}>
              {(id) => (
                <Input
                  id={id}
                  type="url"
                  value={form.website}
                  onChange={set('website')}
                  placeholder="https://"
                />
              )}
            </Field>
            <Field label="Public contact e-mail" optional error={errors.contactEmail}>
              {(id) => (
                <Input id={id} type="email" value={form.contactEmail} onChange={set('contactEmail')} />
              )}
            </Field>
            <Field label="Country" optional error={errors.country}>
              {(id) => <Input id={id} value={form.country} onChange={set('country')} maxLength={80} />}
            </Field>
            <Field label="Registration number" optional error={errors.registrationNumber}>
              {(id) => (
                <Input
                  id={id}
                  value={form.registrationNumber}
                  onChange={set('registrationNumber')}
                  maxLength={80}
                />
              )}
            </Field>
            <Field
              label="Accreditation"
              optional
              hint="The body that accredits you, e.g. University Grants Commission."
              error={errors.accreditation}
              className="sm:col-span-2"
            >
              {(id) => (
                <Input id={id} value={form.accreditation} onChange={set('accreditation')} maxLength={200} />
              )}
            </Field>
            <Field label="About" optional error={errors.description} className="sm:col-span-2">
              {(id) => (
                <Textarea
                  id={id}
                  rows={3}
                  value={form.description}
                  onChange={set('description')}
                  maxLength={1000}
                />
              )}
            </Field>
            {save.isError && !Object.keys(errors).length && (
              <Alert tone="error" className="sm:col-span-2">
                {errorMessage(save.error)}
              </Alert>
            )}
            {admin && (
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" loading={save.isPending}>
                  Save profile
                </Button>
                {saved && <span className="text-sm text-emerald-700">Saved</span>}
              </div>
            )}
          </fieldset>
        </form>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Logo" description="On certificates and verification pages." />
          <div className="flex items-center gap-4 p-5">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200">
              {organization.logoUrl ? (
                <img src={organization.logoUrl} alt="" className="size-full object-contain p-1.5" />
              ) : (
                <Building2 className="size-8 text-slate-300" />
              )}
            </div>
            {admin && (
              <div className="space-y-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm ring-1 ring-slate-300 ring-inset hover:bg-slate-50">
                  <ImageUp className="size-4" /> Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={async (event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      setLogoError(null);
                      try {
                        logo.mutate(await prepareLogo(file));
                      } catch (error) {
                        setLogoError((error as Error).message);
                      }
                    }}
                  />
                </label>
                {organization.hasLogo && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => logo.mutate(null)}
                    loading={logo.isPending}
                  >
                    Remove
                  </Button>
                )}
                <p className="text-xs text-slate-500">PNG, JPEG or WebP. Square works best.</p>
              </div>
            )}
          </div>
          {(logoError || logo.isError) && (
            <div className="px-5 pb-5">
              <Alert tone="error">{logoError ?? errorMessage(logo.error)}</Alert>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Decentralised identifier"
            description="Verifiers resolve this DID to find your public keys."
          />
          <div className="space-y-3 p-5 text-sm">
            <p className="font-mono text-xs break-all text-slate-700">{organization.did}</p>
            <div className="flex flex-wrap items-center gap-3">
              <CopyButton value={organization.did} label="Copy DID" />
              <a
                href={`/issuers/${organization.slug}/did.json`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:underline"
              >
                DID document <ExternalLink className="size-3.5" />
              </a>
            </div>
            <dl className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <OrgStatusBadge status={organization.status} />
              </dd>
              <dt className="text-slate-500">Type</dt>
              <dd className="text-slate-800">{ORG_KIND_LABELS[organization.kind]}</dd>
              <dt className="text-slate-500">Member since</dt>
              <dd className="text-slate-800">{formatDate(organization.createdAt)}</dd>
            </dl>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------------------------- */

const KEY_TONES = { active: 'green', retired: 'slate', revoked: 'red' } as const;

function KeysTab() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const admin = can('admin');
  const keys = useQuery({
    queryKey: ['signing-keys'],
    queryFn: () => api<SigningKey[]>('/v1/organization/keys'),
  });
  const [rotating, setRotating] = useState(false);
  const [revoking, setRevoking] = useState<SigningKey | null>(null);
  const [resign, setResign] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const rotate = useMutation({
    mutationFn: () => api<SigningKey[]>('/v1/organization/keys/rotate', { body: {} }),
    onSuccess: (data) => {
      queryClient.setQueryData(['signing-keys'], data);
      setRotating(false);
      setNotice('A new signing key is active. Credentials signed with the previous key remain valid.');
    },
  });
  const revoke = useMutation({
    mutationFn: (key: SigningKey) =>
      api<{ resigned: number }>(`/v1/organization/keys/${key.id}/revoke`, { body: { resign } }),
    onSuccess: async (data) => {
      setRevoking(null);
      setNotice(
        resign
          ? `Key revoked. ${data.resigned.toLocaleString('en')} credentials were re-signed with a fresh key and keep verifying.`
          : 'Key revoked. Credentials it signed now fail verification.',
      );
      await queryClient.invalidateQueries({ queryKey: ['signing-keys'] });
      await queryClient.invalidateQueries({ queryKey: ['credential'] });
    },
  });

  if (keys.isPending) return <Loading />;
  return (
    <div className="space-y-6">
      {notice && <Alert tone="success">{notice}</Alert>}
      <Card>
        <CardHeader
          title="Signing keys"
          description="Ed25519 keys published in your DID document. Private keys are encrypted at rest and never leave the server."
          actions={
            admin && (
              <Button variant="secondary" onClick={() => setRotating(true)}>
                <RotateCw className="size-4" /> Rotate key
              </Button>
            )
          }
        />
        <ul className="divide-y divide-slate-100">
          {keys.data?.map((key) => (
            <li key={key.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
              <div className="min-w-0 space-y-1">
                <p className="flex items-center gap-2">
                  <KeyRound className="size-4 text-slate-400" />
                  <span className="font-mono text-sm font-medium text-slate-900">#{key.keyId}</span>
                  <Badge tone={KEY_TONES[key.status]}>{key.status}</Badge>
                </p>
                <p className="font-mono text-xs break-all text-slate-500">{key.publicKeyMultibase}</p>
                <p className="text-xs text-slate-500">
                  Fingerprint <span className="font-mono">{key.fingerprint}</span> · created{' '}
                  {formatDate(key.createdAt, 'short')}
                  {key.retiredAt && ` · retired ${formatDate(key.retiredAt, 'short')}`}
                  {key.revokedAt && ` · revoked ${formatDate(key.revokedAt, 'short')}`} · signed{' '}
                  {key.credentials.toLocaleString('en')}
                </p>
              </div>
              {admin && key.status !== 'revoked' && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-700 hover:bg-red-50"
                  onClick={() => {
                    setResign(true);
                    revoke.reset();
                    setRevoking(key);
                  }}
                >
                  <ShieldAlert className="size-4" /> Revoke…
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={rotating}
        onClose={() => setRotating(false)}
        title="Rotate the signing key?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRotating(false)}>
              Cancel
            </Button>
            <Button loading={rotate.isPending} onClick={() => rotate.mutate()}>
              Rotate
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          A new key signs everything from now on. The current key is retired, not revoked: it stays in your
          DID document so the credentials it signed keep verifying. Rotate routinely, for example once a year
          or when staff with key access leave.
        </p>
        {rotate.isError && (
          <Alert tone="error" className="mt-4">
            {errorMessage(rotate.error)}
          </Alert>
        )}
      </Modal>

      <Modal
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        title={`Revoke key #${revoking?.keyId ?? ''}?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevoking(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={revoke.isPending}
              onClick={() => revoking && revoke.mutate(revoking)}
            >
              Revoke key
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-slate-600">
          <Alert tone="error" title="Only if the key may be compromised">
            A revoked key is removed from your DID document’s assertion methods. Any credential signed with
            it, including a forgery made with a stolen copy, fails verification.
          </Alert>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={resign}
              onChange={(event) => setResign(event.target.checked)}
              className="mt-0.5 size-4"
            />
            <span>
              <span className="font-medium text-slate-900">Re-sign genuine credentials with a new key</span>{' '}
              (recommended). The {revoking?.credentials.toLocaleString('en')} credentials in your records keep
              their codes and content and continue to verify.
            </span>
          </label>
          {revoke.isError && <Alert tone="error">{errorMessage(revoke.error)}</Alert>}
        </div>
      </Modal>
    </div>
  );
}

/* --------------------------------------------------------------------------------------------- */

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  issuer: 'Issuer',
  viewer: 'Viewer',
};

const ROLE_HELP: Record<UserRole, string> = {
  admin: 'Everything, including revocation, keys, team and API keys',
  issuer: 'Issues credentials and edits templates',
  viewer: 'Read-only access, e.g. for auditors',
};

function TeamTab() {
  const { can, user } = useAuth();
  const admin = can('admin');
  const queryClient = useQueryClient();
  const team = useQuery({ queryKey: ['team'], queryFn: () => api<User[]>('/v1/team') });
  const [inviting, setInviting] = useState(false);
  const [invite, setInvite] = useState({ name: '', email: '', role: 'issuer' as UserRole });
  const [temporary, setTemporary] = useState<{ email: string; password: string } | null>(null);

  const add = useMutation({
    mutationFn: () => api<{ member: User; temporaryPassword: string }>('/v1/team', { body: invite }),
    onSuccess: async (data) => {
      setTemporary({ email: data.member.email, password: data.temporaryPassword });
      setInvite({ name: '', email: '', role: 'issuer' });
      await queryClient.invalidateQueries({ queryKey: ['team'] });
    },
  });
  const change = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { role?: UserRole; active?: boolean } }) =>
      api<User>(`/v1/team/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team'] }),
  });
  const errors = fieldErrors(add.error);

  if (team.isPending) return <Loading />;
  return (
    <Card>
      <CardHeader
        title="Team"
        description="People who can sign in to your institution’s console."
        actions={
          admin && (
            <Button
              onClick={() => {
                setTemporary(null);
                add.reset();
                setInviting(true);
              }}
            >
              <UserPlus className="size-4" /> Add member
            </Button>
          )
        }
      />
      {change.isError && (
        <div className="px-5 pt-4">
          <Alert tone="error">{errorMessage(change.error)}</Alert>
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {team.data?.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className={member.active ? undefined : 'opacity-60'}>
              <p className="text-sm font-medium text-slate-900">
                {member.name}{' '}
                {member.id === user?.id && <span className="text-xs text-slate-400">(you)</span>}
                {!member.active && <Badge className="ml-2">deactivated</Badge>}
                {member.active && member.mustChangePassword && (
                  <Badge tone="amber" className="ml-2">
                    invited
                  </Badge>
                )}
              </p>
              <p className="text-xs text-slate-500">
                {member.email} ·{' '}
                {member.lastLoginAt
                  ? `last signed in ${relativeTime(member.lastLoginAt)}`
                  : 'never signed in'}
              </p>
            </div>
            {admin && member.id !== user?.id ? (
              <div className="flex items-center gap-2">
                <Select
                  aria-label={`Role of ${member.name}`}
                  value={member.role}
                  onChange={(event) =>
                    change.mutate({ id: member.id, patch: { role: event.target.value as UserRole } })
                  }
                  className="h-8 w-40 text-sm"
                >
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => change.mutate({ id: member.id, patch: { active: !member.active } })}
                >
                  {member.active ? 'Deactivate' : 'Reactivate'}
                </Button>
              </div>
            ) : (
              <Badge tone="blue">{ROLE_LABELS[member.role]}</Badge>
            )}
          </li>
        ))}
      </ul>

      <Modal
        open={inviting}
        onClose={() => setInviting(false)}
        title={temporary ? 'Member added' : 'Add a team member'}
        footer={
          temporary ? (
            <Button onClick={() => setInviting(false)}>Done</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setInviting(false)}>
                Cancel
              </Button>
              <Button
                loading={add.isPending}
                onClick={() => add.mutate()}
                disabled={!invite.name || !invite.email}
              >
                Add member
              </Button>
            </>
          )
        }
      >
        {temporary ? (
          <div className="space-y-4 text-sm">
            <Alert tone="warning" title="Copy this temporary password now">
              It is shown only once. Send it to {temporary.email} over a channel you trust; they choose their
              own password when they first sign in.
            </Alert>
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
              <code className="font-mono text-base text-slate-900">{temporary.password}</code>
              <CopyButton value={temporary.password} />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Full name" error={errors.name}>
              {(id) => (
                <Input
                  id={id}
                  value={invite.name}
                  onChange={(event) => setInvite({ ...invite, name: event.target.value })}
                />
              )}
            </Field>
            <Field label="E-mail" error={errors.email}>
              {(id) => (
                <Input
                  id={id}
                  type="email"
                  value={invite.email}
                  onChange={(event) => setInvite({ ...invite, email: event.target.value })}
                />
              )}
            </Field>
            <Field label="Role" hint={ROLE_HELP[invite.role]}>
              {(id) => (
                <Select
                  id={id}
                  value={invite.role}
                  onChange={(event) => setInvite({ ...invite, role: event.target.value as UserRole })}
                >
                  {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {add.isError && !Object.keys(errors).length && (
              <Alert tone="error">{errorMessage(add.error)}</Alert>
            )}
          </div>
        )}
      </Modal>
    </Card>
  );
}

/* --------------------------------------------------------------------------------------------- */

const SCOPES: { id: string; label: string }[] = [
  { id: 'credentials:issue', label: 'Issue credentials' },
  { id: 'credentials:read', label: 'Read credentials' },
  { id: 'credentials:revoke', label: 'Revoke credentials' },
  { id: 'templates:read', label: 'Read templates' },
];

function ApiKeysTab() {
  const queryClient = useQueryClient();
  const keys = useQuery({ queryKey: ['api-keys'], queryFn: () => api<ApiKey[]>('/v1/api-keys') });
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['credentials:issue', 'credentials:read', 'templates:read']);
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  const create = useMutation({
    mutationFn: () => api<{ key: string; apiKey: ApiKey }>('/v1/api-keys', { body: { name, scopes } }),
    onSuccess: async (data) => {
      setCreated(data.key);
      setName('');
      await queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    },
  });
  const revoke = useMutation({
    mutationFn: (key: ApiKey) => api(`/v1/api-keys/${key.id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setRevoking(null);
      await queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    },
  });

  if (keys.isPending) return <Loading />;
  return (
    <Card>
      <CardHeader
        title="API keys"
        description="Connect your student information system or LMS to issue credentials automatically."
        actions={
          <Button
            onClick={() => {
              setCreated(null);
              create.reset();
              setCreating(true);
            }}
          >
            <Plus className="size-4" /> New API key
          </Button>
        }
      />
      {keys.data?.length === 0 ? (
        <div className="p-5">
          <EmptyState
            icon={<KeyRound className="size-6" />}
            title="No API keys"
            description={
              <>
                Keys authenticate with <code className="font-mono">Authorization: Bearer csk_…</code>. See the{' '}
                <a href="/docs" className="font-medium text-navy-700 hover:underline">
                  API reference
                </a>
                .
              </>
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {keys.data?.map((key) => (
            <li
              key={key.id}
              className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 ${key.revokedAt ? 'opacity-60' : ''}`}
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {key.name} {key.revokedAt && <Badge tone="red">revoked</Badge>}
                </p>
                <p className="text-xs text-slate-500">
                  <span className="font-mono">{key.prefix}…</span> · {key.scopes.join(', ')} · created{' '}
                  {formatDate(key.createdAt, 'short')}
                  {key.createdBy ? ` by ${key.createdBy}` : ''} ·{' '}
                  {key.lastUsedAt ? `last used ${relativeTime(key.lastUsedAt)}` : 'never used'}
                </p>
              </div>
              {!key.revokedAt && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-700 hover:bg-red-50"
                  onClick={() => setRevoking(key)}
                >
                  <Trash2 className="size-4" /> Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title={created ? 'API key created' : 'New API key'}
        footer={
          created ? (
            <Button onClick={() => setCreating(false)}>Done</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setCreating(false)}>
                Cancel
              </Button>
              <Button
                loading={create.isPending}
                disabled={name.trim().length < 2 || !scopes.length}
                onClick={() => create.mutate()}
              >
                Create key
              </Button>
            </>
          )
        }
      >
        {created ? (
          <div className="space-y-4">
            <Alert tone="warning" title="Copy the key now">
              It is shown only once and stored only as a hash. Keep it in your integration’s secret store.
            </Alert>
            <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 ring-1 ring-slate-200">
              <code className="min-w-0 flex-1 font-mono text-xs break-all text-slate-900">{created}</code>
              <CopyButton value={created} />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Field label="Name" hint="What uses this key, e.g. “Registrar SIS”.">
              {(id) => (
                <Input
                  id={id}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                />
              )}
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-800">Permissions</legend>
              <div className="space-y-2">
                {SCOPES.map((scope) => (
                  <label key={scope.id} className="flex items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={scopes.includes(scope.id)}
                      onChange={(event) =>
                        setScopes(
                          event.target.checked
                            ? [...scopes, scope.id]
                            : scopes.filter((item) => item !== scope.id),
                        )
                      }
                    />
                    {scope.label} <code className="font-mono text-xs text-slate-400">{scope.id}</code>
                  </label>
                ))}
              </div>
            </fieldset>
            {create.isError && <Alert tone="error">{errorMessage(create.error)}</Alert>}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        title={`Revoke “${revoking?.name ?? ''}”?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevoking(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={revoke.isPending}
              onClick={() => revoking && revoke.mutate(revoking)}
            >
              Revoke key
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Requests with this key fail immediately. Credentials it issued are not affected.
        </p>
      </Modal>
    </Card>
  );
}

/* --------------------------------------------------------------------------------------------- */

const ACTIONS: Record<string, string> = {
  'organization.registered': 'Registered the institution',
  'organization.updated': 'Updated the public profile',
  'issuer.verified': 'Institution verified by the platform',
  'issuer.suspended': 'Institution suspended by the platform',
  'issuer.pending': 'Institution returned to review',
  'credential.issued': 'Issued a credential',
  'credentials.issued': 'Issued a batch',
  'credential.revoked': 'Revoked a credential',
  'template.created': 'Created a template',
  'template.updated': 'Updated a template',
  'template.archived': 'Archived a template',
  'template.restored': 'Restored a template',
  'key.rotated': 'Rotated the signing key',
  'key.revoked': 'Revoked a signing key',
  'team.member_added': 'Added a team member',
  'team.member_updated': 'Changed a team member',
  'api_key.created': 'Created an API key',
  'api_key.revoked': 'Revoked an API key',
  'user.signed_in': 'Signed in',
  'user.password_changed': 'Changed their password',
};

function ActivityTab() {
  const activity = useQuery({
    queryKey: ['activity'],
    queryFn: () => api<ActivityEntry[]>('/v1/activity?limit=100'),
  });
  if (activity.isPending) return <Loading />;
  return (
    <Card>
      <CardHeader
        title="Activity log"
        description="The latest 100 actions in your institution’s console and API."
      />
      <ul className="divide-y divide-slate-100">
        {activity.data?.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm"
          >
            <p className="text-slate-800">
              <span className="font-medium">{entry.userName ?? 'System'}</span> ·{' '}
              {ACTIONS[entry.action] ?? entry.action}
              {entry.target && <span className="ml-1 font-mono text-xs text-slate-500">{entry.target}</span>}
            </p>
            <time className="text-xs text-slate-400" dateTime={entry.createdAt}>
              {formatDateTime(entry.createdAt)}
            </time>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* --------------------------------------------------------------------------------------------- */

function AccountTab() {
  const { user, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [done, setDone] = useState(false);
  const mismatch = Boolean(form.confirm) && form.confirm !== form.newPassword;

  const change = useMutation({
    mutationFn: () =>
      api<Session>('/v1/auth/password', {
        body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      }),
    onSuccess: (session) => {
      signIn(session);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setDone(true);
    },
  });
  const everywhere = useMutation({
    mutationFn: () => api('/v1/auth/logout-everywhere', { body: {} }),
    onSuccess: () => {
      signOut();
      navigate('/login');
    },
  });
  const errors = fieldErrors(change.error);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!mismatch) change.mutate();
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Change password" description={`Signed in as ${user?.email ?? ''}`} />
        <form onSubmit={submit} className="space-y-4 p-5">
          {user?.mustChangePassword && (
            <Alert tone="warning">You signed in with a temporary password. Choose your own now.</Alert>
          )}
          <Field label="Current password" error={errors.currentPassword}>
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="current-password"
                value={form.currentPassword}
                onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}
                required
              />
            )}
          </Field>
          <Field
            label="New password"
            hint="At least 10 characters, mixing letters with numbers or symbols."
            error={errors.newPassword}
          >
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={form.newPassword}
                onChange={(event) => setForm({ ...form, newPassword: event.target.value })}
                required
                minLength={10}
              />
            )}
          </Field>
          <Field label="Repeat new password" error={mismatch ? 'The passwords do not match' : null}>
            {(id) => (
              <Input
                id={id}
                type="password"
                autoComplete="new-password"
                value={form.confirm}
                onChange={(event) => setForm({ ...form, confirm: event.target.value })}
                required
              />
            )}
          </Field>
          {change.isError && !Object.keys(errors).length && (
            <Alert tone="error">{errorMessage(change.error)}</Alert>
          )}
          {done && <Alert tone="success">Password changed. Your other sessions were signed out.</Alert>}
          <Button type="submit" loading={change.isPending} disabled={mismatch}>
            <ShieldCheck className="size-4" /> Change password
          </Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Sessions" />
        <div className="space-y-4 p-5 text-sm text-slate-600">
          <p>
            Lost a laptop or signed in on a shared computer? End every session of your account, including this
            one.
          </p>
          <Button variant="secondary" loading={everywhere.isPending} onClick={() => everywhere.mutate()}>
            <LogOut className="size-4" /> Sign out everywhere
          </Button>
        </div>
      </Card>
    </div>
  );
}
