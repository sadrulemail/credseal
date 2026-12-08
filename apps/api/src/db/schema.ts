/** Forward-only migrations, applied in order at start-up. Never edit one that has shipped: add another. */
export const MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: '001_initial',
    sql: /* sql */ `
      CREATE TABLE organizations (
        id uuid PRIMARY KEY,
        slug text NOT NULL UNIQUE,
        name text NOT NULL,
        kind text NOT NULL CHECK (kind IN ('platform', 'university', 'college', 'training_center', 'certification_body', 'employer', 'other')),
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'suspended')),
        website text,
        contact_email text,
        country text,
        accreditation text,
        registration_number text,
        description text,
        logo text,
        review_note text,
        reviewed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE users (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        email text NOT NULL UNIQUE,
        name text NOT NULL,
        password_hash text NOT NULL,
        role text NOT NULL CHECK (role IN ('admin', 'issuer', 'viewer')),
        active boolean NOT NULL DEFAULT true,
        must_change_password boolean NOT NULL DEFAULT false,
        session_version integer NOT NULL DEFAULT 1,
        last_login_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX users_org ON users (org_id);

      CREATE TABLE signing_keys (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        key_id text NOT NULL,
        public_key text NOT NULL,
        secret_key_enc text NOT NULL,
        status text NOT NULL CHECK (status IN ('active', 'retired', 'revoked')),
        created_at timestamptz NOT NULL DEFAULT now(),
        retired_at timestamptz,
        revoked_at timestamptz,
        UNIQUE (org_id, key_id)
      );
      CREATE UNIQUE INDEX signing_keys_one_active ON signing_keys (org_id) WHERE status = 'active';

      CREATE TABLE templates (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        name text NOT NULL,
        achievement_type text NOT NULL,
        description text NOT NULL,
        criteria text,
        field_of_study text,
        credits double precision,
        validity_months integer CHECK (validity_months IS NULL OR validity_months > 0),
        design jsonb NOT NULL,
        archived boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX templates_org ON templates (org_id);

      CREATE TABLE status_lists (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        seq integer NOT NULL,
        purpose text NOT NULL CHECK (purpose IN ('revocation', 'suspension')),
        length integer NOT NULL,
        bits bytea NOT NULL,
        used integer NOT NULL DEFAULT 0,
        credential jsonb,
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (org_id, seq)
      );

      CREATE TABLE batches (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        template_id uuid NOT NULL REFERENCES templates(id),
        name text NOT NULL,
        source text NOT NULL CHECK (source IN ('csv', 'api')),
        count integer NOT NULL,
        created_by uuid REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE credentials (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        template_id uuid NOT NULL REFERENCES templates(id),
        batch_id uuid REFERENCES batches(id),
        code text NOT NULL UNIQUE,
        recipient_name text NOT NULL,
        recipient_email text,
        learner_id text,
        grade text,
        completed_on date,
        valid_from timestamptz NOT NULL,
        valid_until timestamptz,
        status_list_id uuid NOT NULL REFERENCES status_lists(id),
        status_index integer NOT NULL,
        status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
        revoked_at timestamptz,
        revocation_reason text,
        revocation_note text,
        revoked_by uuid REFERENCES users(id),
        document jsonb NOT NULL,
        content_hash text NOT NULL,
        key_id uuid NOT NULL REFERENCES signing_keys(id),
        issued_by uuid REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (status_list_id, status_index)
      );
      CREATE INDEX credentials_org_created ON credentials (org_id, created_at DESC);
      CREATE INDEX credentials_org_template ON credentials (org_id, template_id);
      CREATE INDEX credentials_key ON credentials (key_id);

      CREATE TABLE verification_events (
        id bigserial PRIMARY KEY,
        credential_id uuid REFERENCES credentials(id),
        org_id uuid REFERENCES organizations(id),
        method text NOT NULL CHECK (method IN ('qr', 'link', 'code', 'upload', 'api')),
        verdict text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX verification_events_org ON verification_events (org_id, created_at);
      CREATE INDEX verification_events_credential ON verification_events (credential_id, created_at);

      CREATE TABLE ledger (
        seq bigint PRIMARY KEY,
        type text NOT NULL,
        subject text NOT NULL,
        issuer text NOT NULL,
        payload_hash text NOT NULL,
        created_at text NOT NULL,
        prev_hash text NOT NULL,
        hash text NOT NULL UNIQUE
      );
      CREATE INDEX ledger_subject ON ledger (subject);

      CREATE TABLE api_keys (
        id uuid PRIMARY KEY,
        org_id uuid NOT NULL REFERENCES organizations(id),
        created_by uuid NOT NULL REFERENCES users(id),
        name text NOT NULL,
        prefix text NOT NULL,
        key_hash text NOT NULL UNIQUE,
        scopes text[] NOT NULL,
        last_used_at timestamptz,
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE audit_log (
        id bigserial PRIMARY KEY,
        org_id uuid REFERENCES organizations(id),
        user_id uuid REFERENCES users(id),
        action text NOT NULL,
        target text,
        details jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX audit_log_org ON audit_log (org_id, created_at DESC);
    `,
  },
];
