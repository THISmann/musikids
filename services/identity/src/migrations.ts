import { ATTEMPTS_SQL } from "@musikids/service-kit/attempts";
import type { Migration } from "@musikids/service-kit/db";
import { OUTBOX_SQL } from "@musikids/service-kit/outbox";

export const migrations: Migration[] = [
  {
    id: "001_init",
    sql: `
CREATE TABLE staff_accounts (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('teacher', 'admin')),
  status text NOT NULL CHECK (status IN ('active', 'invited', 'suspended', 'deleted')),
  -- NULL : invitation non acceptée, aucune connexion possible.
  password_hash text,
  -- Secrets TOTP chiffrés (AES-256-GCM), jamais renvoyés après l'activation.
  totp_secret text,
  totp_pending text,
  totp_last_counter bigint,
  profile jsonb NOT NULL,
  created_at bigint NOT NULL
);

CREATE TABLE student_accounts (
  id text PRIMARY KEY,
  code text NOT NULL UNIQUE,
  -- Argon2id de « code:image1,image2,image3 ».
  secret_hash text NOT NULL,
  parent_email text,
  profile jsonb NOT NULL,
  created_at bigint NOT NULL
);

CREATE TABLE sessions (
  id text PRIMARY KEY,
  family text NOT NULL,
  subject_kind text NOT NULL CHECK (subject_kind IN ('staff', 'student')),
  subject_id text NOT NULL,
  -- SHA-256 du secret du jeton de rafraîchissement.
  token_hash bytea NOT NULL,
  remember boolean NOT NULL,
  created_at bigint NOT NULL,
  expires_at bigint NOT NULL,
  rotated_at bigint,
  revoked_at bigint
);
CREATE INDEX sessions_subject ON sessions (subject_kind, subject_id);
CREATE INDEX sessions_family ON sessions (family);

CREATE TABLE challenges (
  id_hash bytea PRIMARY KEY,
  account_id text NOT NULL REFERENCES staff_accounts (id) ON DELETE CASCADE,
  remember boolean NOT NULL,
  expires_at bigint NOT NULL,
  tries int NOT NULL DEFAULT 0
);
${ATTEMPTS_SQL}
${OUTBOX_SQL}
`,
  },
];
