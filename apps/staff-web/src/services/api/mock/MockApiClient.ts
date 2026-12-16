import { musicXmlParts, parseMusicXml } from "@musikids/music-core/notation/musicxml";
import { playableLineCount } from "@musikids/music-core/notation/score";
import { ArrangementCreateSchema, FULL_PART, FULL_PART_KEY, partKey, type Arrangement, type ArrangementCreate } from "@musikids/contracts/arrangements";
import { AssignmentsRequestSchema, LINE_MEASURES, MAX_ORCHESTRA_FILE_BYTES, type AssignmentsRequest, type TeacherOrchestraScore } from "@musikids/contracts/orchestra";
import { hashSecret, randomToken, verifySecret } from "@musikids/security/crypto";
import { RateLimiter, type AttemptState, type AttemptStore } from "@musikids/security/rateLimiter";
import { generateTotpSecret, totp, verifyTotp } from "@musikids/security/totp";
import { z } from "../../../config/zod";
import { ApiError, type ApiClient, type DemoTools, type LiveControl } from "../ApiClient";
import {
  LoginRequestSchema,
  SessionSchema,
  TwoFactorRequestSchema,
  type LoginRequest,
  type LoginResult,
  type Session,
  type StaffUser,
  type TwoFactorRequest,
} from "../contracts/auth";
import { endpoints, type EndpointDef, type EndpointInput, type EndpointName, type EndpointOutput } from "../endpoints";
import { handlers, type Ctx } from "./handlers";
import { BroadcastLiveViewer, getOrCreateEngine, hasEngine, LocalLiveControl, type LiveSetup } from "./liveSimulator";
import { MockServerDb, type AccountRow } from "./mockDb";
import { ADMIN_ID, SECOND_ADMIN_ID } from "./seed/admin";
import { createSeedState, SEED_VERSION } from "./seed";
import { TEACHER_ID } from "./seed/people";
import type { MockState } from "./state";

const ACCESS_TTL_MS = 15 * 60_000;
const REMEMBER_TTL_MS = 30 * 86_400_000;
const SESSION_TTL_MS = 12 * 3_600_000;
const CHALLENGE_TTL_MS = 5 * 60_000;
const CHALLENGE_TRIES = 5;
const REFRESH_COOKIE = "mk_staff_refresh";
const BROWSER_SESSION_KEY = "mk_staff_browser_session";

const DEMO_ACCOUNTS: DemoTools["accounts"] = [
  { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!", label: "Enseignant · M. Martin", twoFactor: false },
  { email: "c.dubois@musikids.fr", password: "Partition-2026!", label: "Administratrice · Claire Dubois", twoFactor: true },
  { email: "k.benali@musikids.fr", password: "Partition-2026!", label: "Administrateur · Karim Benali", twoFactor: true },
];

const NOTIFICATIONS: StaffUser["notifications"] = { newSubmission: true, weeklyDigest: true, inactiveStudents: true };

/**
 * Serveur simulé, exécuté dans le navigateur (mode démo). Il applique les
 * règles attendues de la vraie API :
 *
 * - mots de passe hachés (PBKDF2, 210 000 itérations, sel aléatoire),
 *   comparaison à temps constant, même calcul que le compte existe ou non ;
 * - 5 échecs de connexion puis 15 min de blocage, message générique ;
 * - double authentification TOTP (obligatoire pour les administrateurs),
 *   défi valable 5 min et 5 essais, code non rejouable ;
 * - jeton d'accès de 15 min, cookie de rafraîchissement simulé ;
 * - validation zod des entrées et des sorties, contrôle du rôle à chaque
 *   point d'accès, ressources d'un autre enseignant invisibles.
 *
 * Il ne remplace pas un serveur pour la sécurité réelle.
 */
export class MockApiClient implements ApiClient {
  private readonly db = new MockServerDb();
  private readonly loginLimiter: RateLimiter;
  private readonly resetLimiter: RateLimiter;
  private readonly lookupLimiter: RateLimiter;
  private accessToken: string | null = null;
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  readonly demo: DemoTools;

  constructor() {
    const store: AttemptStore = {
      get: (key) => this.db.attempts.get(key),
      set: async (key, state: AttemptState) => {
        await this.db.attempts.put({ key, ...state });
      },
      delete: (key) => this.db.attempts.delete(key),
    };
    this.loginLimiter = new RateLimiter(store, 5, 15 * 60_000);
    this.resetLimiter = new RateLimiter(store, 5, 15 * 60_000);
    this.lookupLimiter = new RateLimiter(store, 20, 10 * 60_000);
    this.demo = {
      accounts: DEMO_ACCOUNTS,
      studentCodes: [
        { code: "LOU-2468", label: "Lou, 8 ans · compte validé, dans aucune classe" },
        { code: "PAU-1357", label: "Paul, 9 ans · en attente de validation parentale" },
      ],
      currentCode: async (email) => {
        await this.boot();
        const account = await this.db.accounts.where("email").equals(email.trim().toLowerCase()).first();
        return account?.totpSecret ? totp(account.totpSecret) : null;
      },
      reset: async () => {
        await this.db.delete();
        sessionStorage.removeItem(BROWSER_SESSION_KEY);
        this.accessToken = null;
        this.ready = null;
        await this.db.open();
      },
    };
  }

  /* ---------- Infrastructure ---------- */

  private boot(): Promise<void> {
    this.ready ??= this.init();
    return this.ready;
  }

  private async network<T>(work: () => Promise<T>): Promise<T> {
    await this.boot();
    await new Promise((r) => setTimeout(r, 90 + Math.random() * 140));
    return work();
  }

  /** Les requêtes d'un onglet sont traitées l'une après l'autre, comme par un serveur. */
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async init() {
    if ((await this.db.accounts.count()) === 0) await this.seedAccounts();
    const doc = await this.db.docs.get("state");
    if (doc?.version !== SEED_VERSION) {
      await this.db.docs.put({ key: "state", version: SEED_VERSION, state: createSeedState(Date.now()) });
    }
  }

  private async seedAccounts() {
    const base = { totpLastCounter: null, pendingTotpSecret: null };
    await this.db.accounts.bulkAdd([
      {
        ...base,
        id: TEACHER_ID,
        email: "p.martin@tilleuls-musique.fr",
        password: await hashSecret("Solfege-2026!"),
        totpSecret: null,
        user: { id: TEACHER_ID, role: "teacher", firstName: "Pierre", lastName: "Martin", displayName: "M. Martin", email: "p.martin@tilleuls-musique.fr", school: "École de musique des Tilleuls", tone: "sand", twoFactorEnabled: false, twoFactorRequired: false, notifications: NOTIFICATIONS },
      },
      {
        ...base,
        id: ADMIN_ID,
        email: "c.dubois@musikids.fr",
        password: await hashSecret("Partition-2026!"),
        totpSecret: generateTotpSecret(),
        user: { id: ADMIN_ID, role: "admin", firstName: "Claire", lastName: "Dubois", displayName: "Claire Dubois", email: "c.dubois@musikids.fr", school: "MusiKids · équipe pédagogique", tone: "lilac", twoFactorEnabled: true, twoFactorRequired: true, notifications: NOTIFICATIONS },
      },
      {
        ...base,
        id: SECOND_ADMIN_ID,
        email: "k.benali@musikids.fr",
        password: await hashSecret("Partition-2026!"),
        totpSecret: generateTotpSecret(),
        user: { id: SECOND_ADMIN_ID, role: "admin", firstName: "Karim", lastName: "Benali", displayName: "Karim Benali", email: "k.benali@musikids.fr", school: "MusiKids · équipe pédagogique", tone: "mint", twoFactorEnabled: true, twoFactorRequired: true, notifications: NOTIFICATIONS },
      },
    ]);
  }

  private async loadState(): Promise<MockState> {
    const doc = await this.db.docs.get("state");
    if (!doc) throw new ApiError("server", "Données de démonstration absentes");
    return doc.state;
  }

  private async saveState(state: MockState) {
    await this.db.docs.put({ key: "state", version: SEED_VERSION, state });
  }

  private async openSession(account: AccountRow, remember: boolean): Promise<Session> {
    const now = Date.now();
    const token = randomToken();
    const expiresAt = now + ACCESS_TTL_MS;
    await this.db.sessions.add({ token, accountId: account.id, expiresAt });
    const marker = remember ? null : randomToken(12);
    if (marker) sessionStorage.setItem(BROWSER_SESSION_KEY, marker);
    else sessionStorage.removeItem(BROWSER_SESSION_KEY);
    await this.db.cookies.put({ name: REFRESH_COOKIE, accountId: account.id, expiresAt: now + (remember ? REMEMBER_TTL_MS : SESSION_TTL_MS), browserSession: marker });
    this.accessToken = token;

    const state = await this.loadState();
    const teacher = state.teachers.find((t) => t.id === account.id);
    if (teacher) {
      teacher.lastLogin = now;
      await this.saveState(state);
    }
    return SessionSchema.parse({ accessToken: token, expiresAt, user: account.user });
  }

  /** Un compte suspendu ou supprimé ne peut plus ouvrir de session. */
  private async assertActive(account: AccountRow) {
    const state = await this.loadState();
    const status = state.teachers.find((t) => t.id === account.id)?.status;
    if (status === "suspended" || status === "deleted") {
      throw new ApiError("forbidden", "Ce compte est suspendu. Contactez l'administrateur de votre établissement.");
    }
  }

  private async refresh(): Promise<Session | null> {
    const cookie = await this.db.cookies.get(REFRESH_COOKIE);
    if (!cookie || cookie.expiresAt < Date.now()) return null;
    if (cookie.browserSession && sessionStorage.getItem(BROWSER_SESSION_KEY) !== cookie.browserSession) {
      await this.db.cookies.delete(REFRESH_COOKIE);
      return null;
    }
    const account = await this.db.accounts.get(cookie.accountId);
    if (!account) return null;
    try {
      await this.assertActive(account);
    } catch {
      await this.db.cookies.delete(REFRESH_COOKIE);
      return null;
    }
    return this.openSession(account, cookie.browserSession === null);
  }

  private async requireAccount(roles: readonly string[]): Promise<AccountRow> {
    let session = this.accessToken ? await this.db.sessions.get(this.accessToken) : undefined;
    if (!session || session.expiresAt < Date.now()) {
      if (session) await this.db.sessions.delete(session.token);
      const restored = await this.refresh();
      if (!restored) throw new ApiError("unauthorized", "Session expirée");
      session = await this.db.sessions.get(restored.accessToken);
    }
    const account = session ? await this.db.accounts.get(session.accountId) : undefined;
    if (!account) throw new ApiError("unauthorized", "Session expirée");
    if (!roles.includes(account.user.role)) throw new ApiError("forbidden", "Accès réservé");
    return account;
  }

  /* ---------- Authentification ---------- */

  login(request: LoginRequest): Promise<LoginResult> {
    return this.network(async () => {
      const parsed = LoginRequestSchema.safeParse(request);
      if (!parsed.success) throw new ApiError("invalid_credentials", "E-mail ou mot de passe incorrect");
      const { password, remember } = parsed.data;
      const email = parsed.data.email.trim().toLowerCase();
      const key = `login:${email}`;
      const check = await this.loginLimiter.check(key);
      if (!check.allowed) throw new ApiError("locked", "Trop d'essais", { retryAfterMs: check.retryAfterMs });

      const account = await this.db.accounts.where("email").equals(email).first();
      // Même calcul que le compte existe ou non : la durée de réponse ne trahit rien.
      const ok = account ? await verifySecret(password, account.password) : (await hashSecret(password), false);
      if (!account || !ok) {
        const after = await this.loginLimiter.fail(key);
        if (!after.allowed) throw new ApiError("locked", "Trop d'essais", { retryAfterMs: after.retryAfterMs });
        throw new ApiError("invalid_credentials", "E-mail ou mot de passe incorrect", { remainingAttempts: after.remaining });
      }
      await this.loginLimiter.succeed(key);
      await this.assertActive(account);

      if (account.user.twoFactorEnabled || account.user.twoFactorRequired) {
        if (!account.totpSecret) throw new ApiError("server", "Double authentification à configurer : contactez le support");
        const challenge = { id: randomToken(), accountId: account.id, remember, expiresAt: Date.now() + CHALLENGE_TTL_MS, tries: 0 };
        await this.db.challenges.put(challenge);
        return { status: "2fa", challengeId: challenge.id, expiresAt: challenge.expiresAt };
      }
      return { status: "ok", session: await this.openSession(account, remember) };
    });
  }

  verifyTwoFactor(request: TwoFactorRequest): Promise<Session> {
    return this.network(async () => {
      const parsed = TwoFactorRequestSchema.safeParse(request);
      if (!parsed.success) throw new ApiError("invalid_code", "Code à 6 chiffres attendu");
      const challenge = await this.db.challenges.get(parsed.data.challengeId);
      if (!challenge || challenge.expiresAt < Date.now()) {
        if (challenge) await this.db.challenges.delete(challenge.id);
        throw new ApiError("unauthorized", "Code expiré : reconnectez-vous");
      }
      const account = await this.db.accounts.get(challenge.accountId);
      if (!account?.totpSecret) throw new ApiError("unauthorized", "Code expiré : reconnectez-vous");

      const counter = await verifyTotp(account.totpSecret, parsed.data.code, { lastCounter: account.totpLastCounter ?? -1 });
      if (counter === null) {
        const tries = challenge.tries + 1;
        if (tries >= CHALLENGE_TRIES) {
          await this.db.challenges.delete(challenge.id);
          throw new ApiError("locked", "Trop d'essais : reconnectez-vous");
        }
        await this.db.challenges.put({ ...challenge, tries });
        throw new ApiError("invalid_code", "Code incorrect", { remainingAttempts: CHALLENGE_TRIES - tries });
      }
      await this.db.challenges.delete(challenge.id);
      const updated = { ...account, totpLastCounter: counter };
      await this.db.accounts.put(updated);
      return this.openSession(updated, challenge.remember);
    });
  }

  restoreSession(): Promise<Session | null> {
    return this.network(() => this.refresh());
  }

  logout(): Promise<void> {
    return this.network(async () => {
      if (this.accessToken) await this.db.sessions.delete(this.accessToken);
      await this.db.cookies.delete(REFRESH_COOKIE);
      sessionStorage.removeItem(BROWSER_SESSION_KEY);
      this.accessToken = null;
    });
  }

  requestPasswordReset(email: string): Promise<void> {
    return this.network(async () => {
      const parsed = z.email().max(254).safeParse(email.trim());
      if (!parsed.success) throw new ApiError("validation", "Adresse e-mail invalide");
      const key = `reset:${parsed.data.toLowerCase()}`;
      const check = await this.resetLimiter.check(key);
      if (!check.allowed) throw new ApiError("rate_limited", "Trop de demandes", { retryAfterMs: check.retryAfterMs });
      await this.resetLimiter.fail(key);
      // Réponse identique que l'adresse existe ou non.
    });
  }

  /* ---------- Points d'accès ---------- */

  call<K extends EndpointName>(name: K, input: EndpointInput<K>): Promise<EndpointOutput<K>> {
    return this.network(() =>
      this.serial(async () => {
        const def = endpoints[name] as EndpointDef;
        const account = await this.requireAccount(def.roles);
        const parsed = def.input.safeParse(input);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          throw new ApiError("validation", issue?.message ?? "Requête invalide");
        }
        const state = await this.loadState();
        const sizeBefore = state.results.length + state.courses.length + state.banks.length;
        const ctx: Ctx = {
          user: account.user,
          account,
          state,
          now: Date.now(),
          lookupLimiter: this.lookupLimiter,
          saveAccount: async (row) => {
            await this.db.accounts.put(row);
          },
          findAccount: (id) => this.db.accounts.get(id),
          revokeOtherSessions: async () => {
            await this.db.sessions.where("accountId").equals(account.id).and((s) => s.token !== this.accessToken).delete();
          },
          revokeSessionsOf: async (id) => {
            await this.db.sessions.where("accountId").equals(id).delete();
            const cookie = await this.db.cookies.get(REFRESH_COOKIE);
            if (cookie?.accountId === id) await this.db.cookies.delete(REFRESH_COOKIE);
          },
        };
        const handler = handlers[name] as unknown as (input: unknown, ctx: Ctx) => unknown;
        const result = await handler(parsed.data, ctx);
        const sizeAfter = state.results.length + state.courses.length + state.banks.length;
        if (def.method !== "GET" || sizeAfter !== sizeBefore) await this.saveState(state);

        const output = def.output.safeParse(result);
        if (!output.success) {
          console.error(`[serveur simulé] réponse invalide pour ${name}`, output.error.issues);
          throw new ApiError("server", "Réponse invalide du serveur simulé");
        }
        return output.data as EndpointOutput<K>;
      }),
    );
  }

  /* ---------- Orchestre (en mémoire, le temps de la démonstration) ---------- */

  private readonly orchestra: (TeacherOrchestraScore & { teacherId: string })[] = [];

  getOrchestra() {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const state = await this.loadState();
      const classes = state.classes.filter((c) => c.teacherId === account.id);
      const students = state.students
        .filter((st) => classes.some((c) => c.studentIds.includes(st.id)))
        .map((st) => {
          const cls = classes.find((c) => c.studentIds.includes(st.id));
          return { id: st.id, firstName: st.firstName, className: cls?.name ?? "", age: st.age, level: st.level, instrument: st.instrument };
        });
      const scores = this.orchestra.filter((o) => o.teacherId === account.id).map(({ teacherId: _t, ...o }) => o);
      return { scores, students };
    });
  }

  uploadOrchestraScore(file: File, title: string) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      if (file.size > MAX_ORCHESTRA_FILE_BYTES) throw new ApiError("validation", "Fichier trop volumineux (4 Mo au plus)");
      const xml = await file.text();
      try {
        const parts = musicXmlParts(xml).map((p) => ({ index: p.index, name: p.name, measures: parseMusicXml(xml, title || file.name, p.index).measures.length, lines: playableLineCount(parseMusicXml(xml, title || file.name, p.index), LINE_MEASURES) }));
        const id = `or-${String(Date.now())}`;
        this.orchestra.unshift({ id, teacherId: account.id, title: (title.trim() || parseMusicXml(xml, file.name.replace(/\.[^.]*$/, "")).title).slice(0, 120), createdAt: Date.now(), parts, assignments: [], takes: [] });
        return { id };
      } catch (error) {
        throw new ApiError("validation", error instanceof Error ? error.message : "Fichier MusicXML illisible");
      }
    });
  }

  addOrchestraParts(scoreId: string, file: File) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const score = this.orchestra.find((o) => o.id === scoreId && o.teacherId === account.id);
      if (!score) throw new ApiError("not_found", "Partition introuvable");
      const xml = await file.text();
      try {
        for (const p of musicXmlParts(xml)) {
          const parsed = parseMusicXml(xml, file.name, p.index);
          score.parts.push({ index: score.parts.length, name: p.name, measures: parsed.measures.length, lines: playableLineCount(parsed, LINE_MEASURES) });
        }
      } catch (error) {
        throw new ApiError("validation", error instanceof Error ? error.message : "Fichier MusicXML illisible");
      }
    });
  }

  setOrchestraAssignments(scoreId: string, request: AssignmentsRequest) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const score = this.orchestra.find((o) => o.id === scoreId && o.teacherId === account.id);
      if (!score) throw new ApiError("not_found", "Partition introuvable");
      score.assignments = AssignmentsRequestSchema.parse(request).assignments;
    });
  }

  deleteOrchestraScore(scoreId: string) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const index = this.orchestra.findIndex((o) => o.id === scoreId && o.teacherId === account.id);
      if (index < 0) throw new ApiError("not_found", "Partition introuvable");
      this.orchestra.splice(index, 1);
    });
  }

  getOrchestraTakeAudio(): Promise<Blob> {
    return Promise.reject(new ApiError("not_found", "Aucun enregistrement dans la démonstration"));
  }

  /* ---------- Pratique quotidienne et arrangements (démonstration, en mémoire) ---------- */

  getPractice(day: string) {
    return this.network(async () => {
      const { students } = await this.getOrchestra();
      const empty = { points: 0, weekPoints: 0, streak: 0, days: [], byKind: {}, lastAt: null };
      return { today: day, students: students.map((st) => ({ ...st, stats: empty })) };
    });
  }

  private readonly arrangements: (Arrangement & { teacherId: string })[] = [];

  getArrangements() {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      return this.arrangements.map(({ teacherId, ...a }) => ({ ...a, mine: teacherId === account.id }));
    });
  }

  createArrangement(request: ArrangementCreate) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const parsed = ArrangementCreateSchema.parse(request);
      const id = `ar-${String(Date.now())}`;
      this.arrangements.unshift({ id, teacherId: account.id, title: parsed.title, composer: parsed.composer, teacher: account.user.displayName, mine: true, createdAt: Date.now(), size: 0, parts: [] });
      return { id };
    });
  }

  uploadArrangementFile(arrangementId: string, part: string, file: File) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const a = this.arrangements.find((x) => x.id === arrangementId && x.teacherId === account.id);
      if (!a) throw new ApiError("not_found", "Arrangement introuvable");
      const full = part === FULL_PART;
      const key = full ? FULL_PART_KEY : partKey(part);
      const kind = /\.pdf$/i.test(file.name) ? "pdf" : /\.(musicxml|xml|mxl)$/i.test(file.name) ? "musicxml" : "audio";
      const entry = { id: `af-${String(Date.now())}-${String(a.size)}`, name: file.name, kind, size: file.size } as const;
      const existing = a.parts.find((p) => p.key === key);
      if (existing) existing.files.push(entry);
      else a.parts.push({ key, name: full ? FULL_PART : part, full, files: [entry] });
      a.size += file.size;
    });
  }

  deleteArrangement(arrangementId: string) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const index = this.arrangements.findIndex((x) => x.id === arrangementId && x.teacherId === account.id);
      if (index < 0) throw new ApiError("not_found", "Arrangement introuvable");
      this.arrangements.splice(index, 1);
    });
  }

  deleteArrangementFile(arrangementId: string, fileId: string) {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const a = this.arrangements.find((x) => x.id === arrangementId && x.teacherId === account.id);
      if (!a) throw new ApiError("not_found", "Arrangement introuvable");
      for (const p of a.parts) p.files = p.files.filter((f) => f.id !== fileId);
      a.parts = a.parts.filter((p) => p.files.length > 0);
    });
  }

  downloadArrangement(): Promise<Blob> {
    return Promise.reject(new ApiError("not_found", "Téléchargement indisponible dans la démonstration"));
  }

  /* ---------- Quiz en direct ---------- */

  openLiveControl(quizId: string, role: "pilot" | "screen" = "pilot"): LiveControl {
    if (role === "screen" && !hasEngine(quizId)) return new BroadcastLiveViewer(quizId);
    const engine = getOrCreateEngine(quizId, () => this.liveSetup(quizId));
    return new LocalLiveControl(engine, role === "screen");
  }

  private liveSetup(quizId: string): Promise<LiveSetup> {
    return this.network(async () => {
      const account = await this.requireAccount(["teacher"]);
      const state = await this.loadState();
      const quiz = state.quizzes.find((q) => q.id === quizId && q.teacherId === account.id);
      const cls = quiz ? state.classes.find((c) => c.id === quiz.classId) : undefined;
      if (!quiz || !cls) throw new ApiError("not_found", "Quiz introuvable");
      const teamOf = (id: string) => (quiz.settings.mode === "team" ? (cls.teams.find((t) => t.memberIds.includes(id))?.id ?? null) : null);
      const players = cls.studentIds
        .map((id) => state.students.find((s) => s.id === id))
        .filter((s) => s !== undefined)
        .map((s) => ({ id: s.id, firstName: s.firstName, tone: s.tone, teamId: teamOf(s.id), skill: s.skills.reduce((a, b) => a + b, 0) / s.skills.length / 100 }));
      const colors: Record<string, string> = { teal: "#23837D", peach: "#E79A6B", lilac: "#9C8FD8", sand: "#E0B04B", pink: "#E58C9A" };
      const { teacherId: _id, ...publicQuiz } = quiz;
      return {
        quiz: publicQuiz,
        players,
        teams: quiz.settings.mode === "team" ? cls.teams.map((t) => ({ id: t.id, name: t.name, color: colors[t.color] ?? "#23837D", captainId: t.captainId })) : [],
        presetsOnly: cls.chatMode === "reactions",
        onStatus: (status) => {
          void this.serial(async () => {
            const fresh = await this.loadState();
            const q = fresh.quizzes.find((x) => x.id === quizId);
            if (q) {
              q.status = status;
              await this.saveState(fresh);
            }
          });
        },
      };
    });
  }
}
