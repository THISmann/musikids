import type { AssignmentsRequest, TeacherOrchestra } from "@musikids/contracts/orchestra";
import type { Arrangement, ArrangementCreate } from "@musikids/contracts/arrangements";
import type { TeacherPractice } from "@musikids/contracts/practice";
import type { LoginRequest, LoginResult, Session, TwoFactorRequest } from "./contracts/auth";
import type { LiveCommand, LiveState } from "./contracts/quiz";
import type { EndpointInput, EndpointName, EndpointOutput } from "./endpoints";

/**
 * Point d'entrée unique vers le serveur. Deux implémentations :
 * `HttpApiClient` (vraie API) et `MockApiClient` (serveur simulé dans le
 * navigateur). Les écrans ne connaissent que cette interface.
 */
export interface ApiClient {
  login(request: LoginRequest): Promise<LoginResult>;
  verifyTwoFactor(request: TwoFactorRequest): Promise<Session>;
  /** Restaure la session à partir du cookie httpOnly de rafraîchissement. */
  restoreSession(): Promise<Session | null>;
  logout(): Promise<void>;
  /** Réponse identique que le compte existe ou non (pas d'énumération). */
  requestPasswordReset(email: string): Promise<void>;
  /** Appel typé d'un point d'accès de la table `endpoints`. */
  call<K extends EndpointName>(name: K, input: EndpointInput<K>): Promise<EndpointOutput<K>>;
  /**
   * Canal temps réel d'un quiz en direct : `pilot` pour le professeur qui
   * pilote, `screen` pour l'écran de projection (lecture seule).
   */
  openLiveControl(quizId: string, role?: "pilot" | "screen"): LiveControl;
  /** Orchestre : partitions MusicXML déposées, parties attribuées et prises des élèves. */
  getOrchestra(): Promise<TeacherOrchestra>;
  uploadOrchestraScore(file: File, title: string): Promise<{ id: string }>;
  addOrchestraParts(scoreId: string, file: File): Promise<void>;
  setOrchestraAssignments(scoreId: string, request: AssignmentsRequest): Promise<void>;
  deleteOrchestraScore(scoreId: string): Promise<void>;
  getOrchestraTakeAudio(scoreId: string, takeId: string): Promise<Blob>;
  // Pratique quotidienne des élèves (`day` : jour local AAAA-MM-JJ)
  getPractice(day: string): Promise<TeacherPractice>;
  // Bibliothèque d'arrangements (partagée entre tous les enseignants et élèves)
  getArrangements(): Promise<Arrangement[]>;
  createArrangement(request: ArrangementCreate): Promise<{ id: string }>;
  uploadArrangementFile(arrangementId: string, part: string, file: File): Promise<void>;
  deleteArrangement(arrangementId: string): Promise<void>;
  deleteArrangementFile(arrangementId: string, fileId: string): Promise<void>;
  downloadArrangement(arrangementId: string, partKey?: string): Promise<Blob>;
  /** Outils de démonstration, présents uniquement avec le serveur simulé. */
  readonly demo?: DemoTools;
}

export interface DemoTools {
  accounts: readonly { email: string; password: string; label: string; twoFactor: boolean }[];
  /** Code TOTP courant d'un compte de démonstration (remplace l'appli d'authentification). */
  currentCode(email: string): Promise<string | null>;
  /** Codes élèves disponibles pour tester l'ajout à une classe. */
  studentCodes: readonly { code: string; label: string }[];
  reset(): Promise<void>;
}

export interface LiveControl {
  onState(listener: (state: LiveState) => void): () => void;
  /** Un aller-retour pour la synchronisation d'horloge : renvoie l'heure serveur. */
  ping(): Promise<number>;
  send(command: LiveCommand): void;
  close(): void;
}

export type ApiErrorCode =
  | "invalid_credentials"
  | "invalid_code"
  | "locked"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "validation"
  | "network"
  | "server";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** Essais restants avant blocage (connexion, code 2FA). */
  readonly remainingAttempts?: number;
  /** Délai avant nouvel essai, en millisecondes. */
  readonly retryAfterMs?: number;

  constructor(code: ApiErrorCode, message: string, extra: { remainingAttempts?: number; retryAfterMs?: number } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    if (extra.remainingAttempts !== undefined) this.remainingAttempts = extra.remainingAttempts;
    if (extra.retryAfterMs !== undefined) this.retryAfterMs = extra.retryAfterMs;
  }
}

export function isApiError(error: unknown, code?: ApiErrorCode): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** Message lisible pour l'utilisateur, sans détail technique. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Une erreur inattendue est survenue.";
  switch (error.code) {
    case "network":
      return "Pas de connexion au serveur. Vérifiez votre réseau.";
    case "unauthorized":
      return "Votre session a expiré. Reconnectez-vous.";
    case "forbidden":
      // Règle métier refusée (double vérification, compte suspendu…) : le serveur explique pourquoi.
      return error.message || "Vous n'avez pas accès à cette ressource.";
    case "not_found":
      return "Élément introuvable.";
    case "rate_limited":
    case "locked":
      return "Trop d'essais. Réessayez dans quelques minutes.";
    case "validation":
      return error.message || "Certaines informations sont invalides.";
    default:
      return error.message || "Une erreur est survenue.";
  }
}
