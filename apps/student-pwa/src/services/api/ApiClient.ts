import type { StudentOrchestraPart, StudentOrchestraSummary, Take, TakeMeta } from "@musikids/contracts/orchestra";
import type { Arrangement } from "@musikids/contracts/arrangements";
import type { ActivityRequest, DailyState } from "@musikids/contracts/practice";
import type { ScoreDocument, ScoreSummary } from "@musikids/contracts/student/scores";
import type {
  AppNotification,
  Classroom,
  Curriculum,
  LiveEvent,
  LoginRequest,
  Session,
  SettingsPatch,
  SignupRequest,
  StepProgress,
  Submission,
  WorkshopTheme,
} from "./contracts";

/**
 * Point d'entrée unique vers le serveur. Deux implémentations :
 * `HttpApiClient` (vraie API) et `MockApiClient` (serveur simulé dans le
 * navigateur). Les écrans ne connaissent que cette interface.
 */
export interface ApiClient {
  // Authentification
  lookupStudent(code: string): Promise<{ firstName: string } | null>;
  login(request: LoginRequest): Promise<Session>;
  signup(request: SignupRequest): Promise<Session>;
  /** Restaure la session à partir du cookie httpOnly de rafraîchissement. */
  restoreSession(): Promise<Session | null>;
  logout(): Promise<void>;
  requestParentHelp(code: string): Promise<void>;
  updateSettings(patch: SettingsPatch): Promise<Session["profile"]>;

  // Contenus (accessibles sans compte, avec le drapeau `free`)
  getCurriculum(): Promise<Curriculum>;
  getWorkshops(): Promise<WorkshopTheme[]>;

  // Partitions lues dans les fichiers MusicXML (compte requis)
  getScores(): Promise<ScoreSummary[]>;
  getScore(scoreId: string): Promise<ScoreDocument>;

  // Progression et classe (compte requis)
  getProgress(): Promise<StepProgress[]>;
  saveStepResult(stepId: string, score: number): Promise<StepProgress>;
  getClasses(): Promise<Classroom[]>;
  getNotifications(): Promise<AppNotification[]>;
  submitHomework(submission: Submission, recording?: Blob): Promise<void>;

  // Orchestre : parties attribuées par le professeur, enregistrées ligne par ligne (compte requis)
  getOrchestra(): Promise<StudentOrchestraSummary[]>;
  getOrchestraPart(scoreId: string): Promise<StudentOrchestraPart>;
  submitOrchestraTake(scoreId: string, meta: TakeMeta, recording: Blob): Promise<Take>;
  getOrchestraTakeAudio(scoreId: string, takeId: string): Promise<Blob>;

  // Points et pratique quotidienne (compte requis). `day` : jour local AAAA-MM-JJ.
  getDaily(day: string): Promise<DailyState>;
  reportActivity(activity: ActivityRequest): Promise<DailyState>;

  // Bibliothèque d'arrangements (compte requis) : ZIP complet, ZIP d'une partie, ou un fichier
  getArrangements(): Promise<Arrangement[]>;
  downloadArrangement(arrangementId: string, partKey?: string): Promise<Blob>;
  downloadArrangementFile(arrangementId: string, fileId: string): Promise<Blob>;

  // Quiz en direct
  openLiveQuiz(quizId: string): LiveChannel;
}

export interface LiveChannel {
  onEvent(listener: (event: LiveEvent) => void): () => void;
  /** Un aller-retour pour la synchronisation d'horloge : renvoie l'heure serveur. */
  ping(): Promise<number>;
  answer(questionId: string, choiceId: string): void;
  propose(questionId: string, choiceId: string): void;
  react(questionId: string, text: string): void;
  close(): void;
}

export type ApiErrorCode =
  | "invalid_credentials"
  | "locked"
  | "unauthorized"
  | "not_found"
  | "rate_limited"
  | "validation"
  | "network"
  | "server";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** Essais restants avant blocage (connexion). */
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
