-- Application data (including signatures and identifiers) is encrypted by Node before insertion.
CREATE TABLE IF NOT EXISTS applications (
  id uuid PRIMARY KEY,
  submission_id text NOT NULL UNIQUE,
  payload_fingerprint text NOT NULL,
  reference_number text NOT NULL UNIQUE,
  program_key text NOT NULL,
  program_title text NOT NULL,
  applicant_name text NOT NULL,
  search_name text NOT NULL,
  applicant_key_hash text NOT NULL,
  barangay text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'for_review' CHECK (status IN ('for_review','duplicate_review','verified','needs_clarification','declined','rejected_duplicate')),
  duplicate_of uuid REFERENCES applications(id),
  duplicate_flag boolean NOT NULL DEFAULT false,
  encrypted_payload text NOT NULL,
  sheets_state text NOT NULL DEFAULT 'pending' CHECK (sheets_state IN ('pending','synced','failed','disabled')),
  sheets_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_apps_duplicate ON applications (applicant_key_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_apps_status ON applications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_apps_program ON applications (program_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_apps_search ON applications (search_name);
CREATE TABLE IF NOT EXISTS drafts (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  program_key text NOT NULL,
  encrypted_snapshot text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
CREATE INDEX IF NOT EXISTS idx_drafts_expiry ON drafts(expires_at);
CREATE TABLE IF NOT EXISTS staff_sessions (
  token_hash text PRIMARY KEY,
  staff_username text NOT NULL,
  staff_role text NOT NULL,
  csrf_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON staff_sessions(expires_at);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  staff_username text NOT NULL,
  action text NOT NULL,
  application_id uuid,
  detail text NOT NULL DEFAULT '',
  happened_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_date ON audit_log(happened_at DESC);

-- Staff identities added by PESO administrators; Railway-managed staff remain separate.
CREATE TABLE IF NOT EXISTS staff_accounts (
  username text PRIMARY KEY,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','reviewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_accounts_username_ci ON staff_accounts (LOWER(username));
-- Retryable Google reporting-copy deletions. No applicant personal data is stored here.
CREATE TABLE IF NOT EXISTS sheet_deletion_queue (
  reference_number text PRIMARY KEY,
  program_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
