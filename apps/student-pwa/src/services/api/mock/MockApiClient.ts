import { z } from "../../../config/zod";
import { quizPassed } from "@musikids/music-core/exercises/scoring";
import { hashSecret, randomToken, verifySecret } from "@musikids/security/crypto";
import { RateLimiter, type AttemptState, type AttemptStore } from "@musikids/security/rateLimiter";
import { ApiError, type ApiClient, type LiveChannel } from "../ApiClient";
import {
  ClassroomsSchema,
  CurriculumSchema,
  LoginRequestSchema,
  ProfileSchema,
  SessionSchema,
  SettingsPatchSchema,
  SignupRequestSchema,
  StudentCodeSchema,
  SubmissionSchema,
  WorkshopsSchema,
  type AppNotification,
  type Classroom,
  type LoginRequest,
  type Profile,
  type Session,
  type SettingsPatch,
  type SignupRequest,
  type StepProgress,
  type Submission,
} from "../contracts";
import { LiveSimulator } from "./liveSimulator";
import { MockServerDb, type AccountRow } from "./mockDb";
import { seedScore, seedScoreList } from "./seedScores";
import { SEED_MODULES, SEED_WORKSHOPS, seedClassrooms } from "./seedContent";

const ACCESS_TTL_MS = 15 * 60_000;
const REFRESH_TTL_MS = 30 * 86_400_000;
const REFRESH_COOKIE = "mk_refresh";
/** Délai après lequel le parent « clique » sur le lien de validation. */
const PARENT_AUTO_VALIDATE_MS = 20_000;

export const DEMO_ACCOUNT = { code: "LEA-4821", images: ["sun", "fish", "star"] as const };

/**
 * Serveur simulé, exécuté dans le navigateur. Il applique les mêmes règles
 * que l'API attendue : validation des entrées, secrets hachés (PBKDF2 +
 * sel), comparaison à temps constant, 5 essais puis 5 min de blocage,
 * jetons aléatoires à durée de vie courte. Il ne remplace pas un serveur
 * pour la sécurité réelle : il sert à la démo et au développement.
 */
export class MockApiClient implements ApiClient {
  private readonly db = new MockServerDb();
  private readonly limiter: RateLimiter;
  private readonly lookupLimiter: RateLimiter;
  private accessToken: string | null = null;
  private initial = "?";
  private ready: Promise<void> | null = null;

  constructor() {
    const store: AttemptStore = {
      get: (key) => this.db.attempts.get(key),
      set: async (key, state: AttemptState) => {
        await this.db.attempts.put({ key, ...state });
      },
      delete: (key) => this.db.attempts.delete(key),
    };
    this.limiter = new RateLimiter(store);
    // Limite la recherche de codes pour freiner l'énumération des comptes.
    this.lookupLimiter = new RateLimiter(store, 20, 10 * 60_000);
  }

  // ---------- Infrastructure ----------

  private async network<T>(work: () => Promise<T>): Promise<T> {
    this.ready ??= this.seed();
    await this.ready;
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 160));
    return work();
  }

  private async seed() {
    if ((await this.db.accounts.count()) > 0) return;
    const profile: Profile = {
      id: "acc-lea",
      code: DEMO_ACCOUNT.code,
      firstName: "Léa",
      avatar: "leaf",
      age: 8,
      instrument: "violin",
      level: "initiation",
      interests: ["Chansons", "Rythme", "Jeux d'écoute", "Musiques de films", "Lire les notes"],
      naming: "latin",
      accountStatus: "active",
    };
    await this.db.accounts.add({
      id: profile.id,
      code: profile.code,
      profile,
      secret: await hashSecret(secretMaterial(profile.code, DEMO_ACCOUNT.images)),
      parentEmail: "parent.lea@exemple.fr",
      createdAt: Date.now(),
    });
    const passed: [string, number][] = [
      ["solfege-1", 9], ["solfege-2", 8], ["solfege-3", 9], ["solfege-4", 10], ["solfege-5", 9], ["solfege-6", 8],
      ["piano-1", 8], ["piano-2", 7],
    ];
    await this.db.progress.bulkAdd(passed.map(([stepId, bestScore]) => ({ accountId: profile.id, stepId, bestScore, passed: true })));
  }

  private async openSession(account: AccountRow): Promise<Session> {
    const token = randomToken();
    const expiresAt = Date.now() + ACCESS_TTL_MS;
    await this.db.sessions.add({ token, accountId: account.id, expiresAt });
    await this.db.cookies.put({ name: REFRESH_COOKIE, value: account.id, expiresAt: Date.now() + REFRESH_TTL_MS });
    this.accessToken = token;
    this.initial = account.profile.firstName.charAt(0).toUpperCase();
    return SessionSchema.parse({ accessToken: token, expiresAt, profile: await this.currentProfile(account) });
  }

  private async currentProfile(account: AccountRow): Promise<Profile> {
    if (account.profile.accountStatus === "pending_parent" && Date.now() - account.createdAt > PARENT_AUTO_VALIDATE_MS) {
      account.profile = { ...account.profile, accountStatus: "active" };
      await this.db.accounts.put(account);
    }
    return account.profile;
  }

  private async requireAccount(): Promise<AccountRow> {
    const session = this.accessToken ? await this.db.sessions.get(this.accessToken) : undefined;
    if (!session || session.expiresAt < Date.now()) throw new ApiError("unauthorized", "Session expirée");
    const account = await this.db.accounts.get(session.accountId);
    if (!account) throw new ApiError("unauthorized", "Compte introuvable");
    return account;
  }

  // ---------- Authentification ----------

  lookupStudent(code: string) {
    return this.network(async () => {
      const parsed = StudentCodeSchema.safeParse(code);
      if (!parsed.success) return null;
      const check = await this.lookupLimiter.check("lookup");
      if (!check.allowed) throw new ApiError("rate_limited", "Trop de recherches", { retryAfterMs: check.retryAfterMs });
      const account = await this.db.accounts.where("code").equals(parsed.data).first();
      if (!account) {
        await this.lookupLimiter.fail("lookup");
        return null;
      }
      return { firstName: account.profile.firstName };
    });
  }

  login(request: LoginRequest) {
    return this.network(async () => {
      const { code, images } = LoginRequestSchema.parse(request);
      const key = `login:${code}`;
      const check = await this.limiter.check(key);
      if (!check.allowed) throw new ApiError("locked", "Compte bloqué", { retryAfterMs: check.retryAfterMs });

      const account = await this.db.accounts.where("code").equals(code).first();
      // Même calcul que le compte existe ou non : le temps de réponse ne trahit rien.
      const ok = account
        ? await verifySecret(secretMaterial(code, images), account.secret)
        : (await hashSecret(secretMaterial(code, images)), false);

      if (!account || !ok) {
        const after = await this.limiter.fail(key);
        if (!after.allowed) throw new ApiError("locked", "Compte bloqué", { retryAfterMs: after.retryAfterMs });
        throw new ApiError("invalid_credentials", "Images incorrectes", { remainingAttempts: after.remaining });
      }
      await this.limiter.succeed(key);
      return this.openSession(account);
    });
  }

  signup(request: SignupRequest) {
    return this.network(async () => {
      const data = SignupRequestSchema.parse(request);
      const code = await this.uniqueCode(data.firstName);
      const profile = ProfileSchema.parse({
        id: `acc-${randomToken(9)}`,
        code,
        firstName: data.firstName,
        avatar: data.avatar,
        age: data.age,
        instrument: data.instrument,
        level: data.level === "unknown" ? (data.age <= 7 ? "eveil" : "initiation") : data.level,
        interests: data.interests,
        naming: data.naming,
        accountStatus: "pending_parent",
      });
      const account: AccountRow = {
        id: profile.id,
        code,
        profile,
        secret: await hashSecret(secretMaterial(code, data.images)),
        parentEmail: data.parentEmail,
        createdAt: Date.now(),
      };
      await this.db.accounts.add(account);
      return this.openSession(account);
    });
  }

  private async uniqueCode(firstName: string): Promise<string> {
    const letters = firstName
      .normalize("NFD")
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase()
      .padEnd(3, "X")
      .slice(0, 3);
    for (;;) {
      const digits = String(crypto.getRandomValues(new Uint16Array(1))[0] ?? 0).padStart(4, "0").slice(-4);
      const code = `${letters}-${digits}`;
      if (!(await this.db.accounts.where("code").equals(code).first())) return code;
    }
  }

  restoreSession() {
    return this.network(async () => {
      const cookie = await this.db.cookies.get(REFRESH_COOKIE);
      if (!cookie || cookie.expiresAt < Date.now()) return null;
      const account = await this.db.accounts.get(cookie.value);
      return account ? this.openSession(account) : null;
    });
  }

  logout() {
    return this.network(async () => {
      if (this.accessToken) await this.db.sessions.delete(this.accessToken);
      await this.db.cookies.delete(REFRESH_COOKIE);
      this.accessToken = null;
    });
  }

  requestParentHelp(code: string) {
    return this.network(() => {
      // Réponse identique que le code existe ou non (pas d'énumération).
      StudentCodeSchema.parse(code);
      return Promise.resolve();
    });
  }

  updateSettings(patch: SettingsPatch) {
    return this.network(async () => {
      const account = await this.requireAccount();
      account.profile = ProfileSchema.parse({ ...account.profile, ...SettingsPatchSchema.parse(patch) });
      await this.db.accounts.put(account);
      return account.profile;
    });
  }

  // ---------- Contenus ----------

  getCurriculum() {
    return this.network(() => Promise.resolve(CurriculumSchema.parse({ modules: SEED_MODULES })));
  }

  getWorkshops() {
    return this.network(() => Promise.resolve(WorkshopsSchema.parse(SEED_WORKSHOPS)));
  }

  // ---------- Partitions ----------

  getScores() {
    return this.network(async () => {
      await this.requireAccount();
      return seedScoreList();
    });
  }

  getScore(scoreId: string) {
    return this.network(async () => {
      await this.requireAccount();
      const score = await seedScore(scoreId);
      if (!score) throw new ApiError("not_found", "Partition introuvable");
      return score;
    });
  }

  // ---------- Progression et classe ----------

  getProgress() {
    return this.network(async () => {
      const account = await this.requireAccount();
      const rows = await this.db.progress.where("accountId").equals(account.id).toArray();
      return rows.map(({ stepId, bestScore, passed }) => ({ stepId, bestScore, passed }));
    });
  }

  saveStepResult(stepId: string, score: number) {
    return this.network(async () => {
      const account = await this.requireAccount();
      const safeScore = z.number().int().min(0).max(10).parse(score);
      const current = await this.db.progress.get([account.id, stepId]);
      const row = {
        accountId: account.id,
        stepId,
        bestScore: Math.max(current?.bestScore ?? 0, safeScore),
        passed: (current?.passed ?? false) || quizPassed(safeScore),
      };
      await this.db.progress.put(row);
      return { stepId, bestScore: row.bestScore, passed: row.passed } satisfies StepProgress;
    });
  }

  getClasses() {
    return this.network(async () => {
      const account = await this.requireAccount();
      const submissions = await this.db.submissions.where("accountId").equals(account.id).toArray();
      const submitted = new Set(submissions.map((s) => s.submission.homeworkId));
      const classes: Classroom[] = account.id === "acc-lea" ? seedClassrooms(Date.now()) : [];
      return ClassroomsSchema.parse(
        classes.map((c) => ({
          ...c,
          items: c.items.map((item) => (submitted.has(item.id) && item.status === "todo" ? { ...item, status: "submitted" as const } : item)),
        })),
      );
    });
  }

  getNotifications() {
    return this.network(async () => {
      const account = await this.requireAccount();
      const notes: AppNotification[] =
        account.id === "acc-lea"
          ? [{ id: "n1", text: "M. Martin t'a ajoutée à sa classe", detail: "Initiation 1", at: Date.now() - 2 * 60_000 }]
          : [];
      return notes;
    });
  }

  submitHomework(submission: Submission, recording?: Blob) {
    return this.network(async () => {
      const account = await this.requireAccount();
      const data = SubmissionSchema.parse(submission);
      if (recording && (recording.size === 0 || recording.size > 20 * 1024 * 1024)) {
        throw new ApiError("validation", "Enregistrement invalide");
      }
      await this.db.submissions.add({ accountId: account.id, submission: data, hasRecording: Boolean(recording), at: Date.now() });
    });
  }

  openLiveQuiz(quizId: string): LiveChannel {
    return new LiveSimulator(quizId, this.initial);
  }
}

/** Le secret est lié au code : deux élèves aux mêmes images ont des empreintes différentes. */
function secretMaterial(code: string, images: readonly string[]): string {
  return `${code}:${images.join(",")}`;
}
