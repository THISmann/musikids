import Dexie, { type EntityTable } from "dexie";
import type { SecretHash } from "@musikids/security/crypto";
import type { AttemptState } from "@musikids/security/rateLimiter";
import type { Profile, StepProgress, Submission } from "../contracts";

/**
 * Base du serveur simulé. Elle est séparée de la base de l'application
 * (`musikids`) : elle représente ce qui serait stocké côté serveur. Les
 * images secrètes n'y sont jamais en clair, seulement hachées.
 */
export interface AccountRow {
  id: string;
  code: string;
  profile: Profile;
  secret: SecretHash;
  parentEmail: string;
  createdAt: number;
}

export interface SessionRow {
  token: string;
  accountId: string;
  expiresAt: number;
}

export interface AttemptRow extends AttemptState {
  key: string;
}

export interface ProgressRow extends StepProgress {
  accountId: string;
}

export interface SubmissionRow {
  id?: number;
  accountId: string;
  submission: Submission;
  hasRecording: boolean;
  at: number;
}

/** Simule le cookie httpOnly de rafraîchissement (inaccessible au code de l'app). */
export interface CookieRow {
  name: string;
  value: string;
  expiresAt: number;
}

export class MockServerDb extends Dexie {
  accounts!: EntityTable<AccountRow, "id">;
  sessions!: EntityTable<SessionRow, "token">;
  attempts!: EntityTable<AttemptRow, "key">;
  progress!: Dexie.Table<ProgressRow, [string, string]>;
  submissions!: EntityTable<SubmissionRow, "id">;
  cookies!: EntityTable<CookieRow, "name">;

  constructor() {
    super("musikids-mock-server");
    this.version(1).stores({
      accounts: "id, &code",
      sessions: "token, accountId",
      attempts: "key",
      progress: "[accountId+stepId], accountId",
      submissions: "++id, accountId",
      cookies: "name",
    });
  }
}
