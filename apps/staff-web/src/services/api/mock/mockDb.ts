import Dexie, { type EntityTable } from "dexie";
import type { SecretHash } from "@musikids/security/crypto";
import type { AttemptState } from "@musikids/security/rateLimiter";
import type { StaffUser } from "../contracts/auth";
import type { MockState } from "./state";

/**
 * Base du serveur simulé (« côté serveur »), séparée de tout stockage de
 * l'application. Mots de passe hachés (PBKDF2 + sel), jamais en clair ; le
 * secret TOTP n'est jamais renvoyé à l'application après l'activation.
 */
export interface AccountRow {
  id: string;
  email: string;
  password: SecretHash;
  user: StaffUser;
  totpSecret: string | null;
  /** Dernier pas de temps accepté : un code ne sert qu'une fois. */
  totpLastCounter: number | null;
  /** Secret proposé pendant l'activation, en attente de confirmation. */
  pendingTotpSecret: string | null;
}

export interface SessionRow {
  token: string;
  accountId: string;
  expiresAt: number;
}

/** Étape intermédiaire de connexion : mot de passe vérifié, code 2FA attendu. */
export interface ChallengeRow {
  id: string;
  accountId: string;
  remember: boolean;
  expiresAt: number;
  tries: number;
}

export interface AttemptRow extends AttemptState {
  key: string;
}

/**
 * Simule le cookie httpOnly de rafraîchissement. `browserSession` reproduit
 * un cookie de session (sans « Rester connecté ») : il ne survit pas à la
 * fermeture du navigateur.
 */
export interface CookieRow {
  name: string;
  accountId: string;
  expiresAt: number;
  browserSession: string | null;
}

export interface DocRow {
  key: string;
  version: number;
  state: MockState;
}

export class MockServerDb extends Dexie {
  accounts!: EntityTable<AccountRow, "id">;
  sessions!: EntityTable<SessionRow, "token">;
  challenges!: EntityTable<ChallengeRow, "id">;
  attempts!: EntityTable<AttemptRow, "key">;
  cookies!: EntityTable<CookieRow, "name">;
  docs!: EntityTable<DocRow, "key">;

  constructor() {
    super("musikids-staff-mock-server");
    this.version(1).stores({
      accounts: "id, &email",
      sessions: "token, accountId",
      challenges: "id",
      attempts: "key",
      cookies: "name",
      docs: "key",
    });
  }
}
