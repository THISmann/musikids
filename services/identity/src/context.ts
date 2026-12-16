import type { RateLimiter } from "@musikids/security/rateLimiter";
import type { Pool } from "@musikids/service-kit/db";
import type { InternalClient } from "@musikids/service-kit/internal";
import type { JwtVerifier, TokenSubject } from "@musikids/service-kit/jwt";
import type { IdentityConfig } from "./config";
import type { SecretBox } from "./crypto";
import type { StaffRow, StudentRow } from "./repo";
import type { Sessions } from "./sessions";

export interface IdentityDeps {
  pool: Pool;
  config: IdentityConfig;
  sessions: Sessions;
  box: SecretBox;
  verifier: JwtVerifier;
  classroom: InternalClient;
  limiters: {
    /** 5 mots de passe faux par adresse, puis 15 min de blocage. */
    staffLogin: RateLimiter;
    /** 5 demandes de réinitialisation par adresse et par quart d'heure. */
    reset: RateLimiter;
    /** 5 combinaisons d'images fausses par code, puis 5 min de blocage (cahier des charges). */
    studentLogin: RateLimiter;
    /** Recherche de codes élèves : 20 échecs par client et par 10 min (anti-énumération). */
    lookup: RateLimiter;
    /** Aide parentale : 5 demandes par code et par heure. */
    parentHelp: RateLimiter;
    /** Codes 2FA faux par compte, tous défis confondus : 10, puis 15 min de blocage. */
    twoFactor: RateLimiter;
    /** Mot de passe actuel faux (changement, désactivation 2FA) : 5 par compte, puis 15 min. */
    password: RateLimiter;
    /** Connexions adultes échouées par adresse IP, toutes adresses e-mail confondues (anti-pulvérisation). */
    staffIp: RateLimiter;
    /** Connexions élèves échouées par adresse IP, tous codes confondus (une classe partage souvent une IP). */
    studentIp: RateLimiter;
  };
}

export function staffSubject(row: StaffRow, family: string): TokenSubject {
  return { sub: row.id, role: row.role, sid: family, given_name: row.profile.firstName, family_name: row.profile.lastName, tone: row.profile.tone };
}

export function studentSubject(row: StudentRow, family: string): TokenSubject {
  return { sub: row.id, role: "student", sid: family, given_name: row.profile.firstName, tone: row.profile.tone };
}
