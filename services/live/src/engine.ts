import type { LiveSetup } from "@musikids/contracts/internal";
import type { LiveCommand, LiveQuestion, LiveState, LiveStudent } from "@musikids/contracts/staff/quiz";
import { ArchColorSchema, type LiveEvent } from "@musikids/contracts/student/contracts";
import { hashSeed } from "@musikids/demo-data/staff/teaching";
import { createRng, pick, randomInt, shuffle, type Rng } from "@musikids/music-core/music/random";
import { buildQuestions, explanation, studentQuestionId, toStudentQuestion } from "./questions";

/**
 * Moteur d'un quiz en direct : une instance par quiz, en mémoire, partagée
 * par l'écran de pilotage, l'écran de projection et les élèves connectés.
 *
 * Phases : lobby → countdown → question ⇄ paused → reveal → … → finished.
 * Les élèves réels répondent via leur WebSocket ; en démonstration, les
 * élèves non connectés sont joués par des « bots » qui arrivent, chargent
 * et répondent avec une réussite liée à leur niveau.
 */

export const TICK_MS = 250;
const COUNTDOWN_MS = 3000;
/** Délai minimal avant une correction anticipée (tout le monde a répondu). */
const MIN_QUESTION_MS = 4000;
const FEED_MAX = 12;

/** Réactions acceptées des élèves (liste fermée : pas de texte libre entre enfants). */
export const STUDENT_REACTIONS = ["Je pense que c'est ça !", "Réécoute !", "Je ne sais pas", "Bravo !"] as const;
const BOT_PRESETS = ["Je pense que c'est ça", "Réécoute !", "On vote ?", "D'accord !", "Bravo !"];

export interface EngineOptions {
  /** Élèves virtuels pour les élèves non connectés (démonstration). */
  demoBots: boolean;
  /** Démonstration sans professeur : démarre et enchaîne seul les questions. */
  autopilot: boolean;
  autopilotStartMs: number;
  autopilotNextMs: number;
  onStatus: (status: "live" | "done") => void;
  /** Horloge injectable (tests). */
  now?: () => number;
}

export type StudentSink = (event: LiveEvent) => void;

interface Plan {
  at: number;
  choiceId: string;
}

interface TeamRound {
  /** choiceId → identifiants des votants. */
  proposals: Map<string, string[]>;
  reactions: { from: string; text: string }[];
  locked: string | null;
  lockedMs: number;
}

function initial(firstName: string): string {
  return (firstName.trim().charAt(0) || "?").toUpperCase();
}

export class LiveEngine {
  readonly setup: LiveSetup;
  private state: LiveState;
  private readonly questions: LiveQuestion[];
  private readonly options: EngineOptions;
  private readonly now: () => number;
  private readonly rng: Rng;
  private readonly started: number;
  private readonly arrivals = new Map<string, { at: number; stall: boolean; never: boolean }>();
  private plans = new Map<string, Plan>();
  private teamRounds = new Map<string, TeamRound>();
  private readonly realAnswers = new Map<string, string>();
  private readonly goodAnswers = new Map<string, number>();
  private readonly staffListeners = new Set<(state: LiveState) => void>();
  private readonly students = new Map<string, Set<StudentSink>>();
  private pilots = 0;
  private firstStudentAt: number | null = null;
  private revealedAt = 0;
  private pausedAt = 0;
  private autopiloted = false;
  private finishedAt: number | null = null;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(setup: LiveSetup, options: EngineOptions) {
    this.setup = setup;
    this.options = options;
    this.now = options.now ?? Date.now;
    this.started = this.now();
    this.rng = createRng(hashSeed(`${setup.quiz.id}:${String(this.started)}`));
    this.questions = buildQuestions(setup.quiz);
    const order = shuffle(this.rng, setup.players.map((p) => p.id));
    order.forEach((id, i) => {
      this.arrivals.set(id, { at: 600 + this.rng() * 7000, stall: i === order.length - 3, never: i >= order.length - 2 });
    });
    this.state = {
      quizId: setup.quiz.id,
      phase: "lobby",
      question: null,
      endsAt: null,
      pausedRemainingMs: null,
      students: setup.players.map((p) => ({ id: p.id, firstName: p.firstName, tone: p.tone, teamId: p.teamId, presence: "absent", loading: 0, answer: null, score: 0 })),
      teams: setup.teams.map((t) => ({ id: t.id, name: t.name, color: t.color, status: "thinking", proposals: 0, score: 0, feed: [] })),
      clockSpreadMs: randomInt(this.rng, 38, 80),
    };
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.timer.unref();
  }

  get phase(): LiveState["phase"] {
    return this.state.phase;
  }

  get connections(): number {
    let n = this.staffListeners.size;
    for (const sinks of this.students.values()) n += sinks.size;
    return n;
  }

  get finishedSince(): number | null {
    return this.finishedAt;
  }

  hasPlayer(studentId: string): boolean {
    return this.setup.players.some((p) => p.id === studentId);
  }

  /* ---------- Abonnements ---------- */

  /** Écran du professeur : reçoit l'état complet (copie) à chaque changement. */
  subscribeStaff(listener: (state: LiveState) => void, pilot: boolean): () => void {
    this.staffListeners.add(listener);
    if (pilot) this.pilots++;
    listener(structuredClone(this.state));
    return () => {
      this.staffListeners.delete(listener);
      if (pilot) this.pilots--;
    };
  }

  /** Élève connecté : il remplace son bot, et reçoit les événements qui le concernent. */
  joinStudent(studentId: string, sink: StudentSink): () => void {
    const st = this.student(studentId);
    if (!st) return () => undefined;
    let sinks = this.students.get(studentId);
    if (!sinks) {
      sinks = new Set();
      this.students.set(studentId, sinks);
    }
    sinks.add(sink);
    this.plans.delete(studentId);
    this.firstStudentAt ??= this.now();
    st.presence = "ready";
    st.loading = 100;
    this.replay(studentId, sink);
    this.broadcastLobby();
    this.emitStaff();
    return () => {
      sinks.delete(sink);
      if (sinks.size > 0) return;
      this.students.delete(studentId);
      st.presence = "disconnected";
      this.broadcastLobby();
      this.emitStaff();
    };
  }

  private student(id: string): LiveStudent | undefined {
    return this.state.students.find((s) => s.id === id);
  }

  private isReal(id: string): boolean {
    return this.students.has(id);
  }

  private emitStaff() {
    const snapshot = structuredClone(this.state);
    this.staffListeners.forEach((l) => l(snapshot));
  }

  private sendTo(studentId: string, event: LiveEvent) {
    this.students.get(studentId)?.forEach((sink) => sink(event));
  }

  private eachStudent(fn: (studentId: string) => LiveEvent | null) {
    for (const id of this.students.keys()) {
      const event = fn(id);
      if (event) this.sendTo(id, event);
    }
  }

  /* ---------- Commandes du professeur ---------- */

  command(command: LiveCommand, fromAutopilot = false) {
    const now = this.now();
    const s = this.state;
    switch (command) {
      case "start":
        if (s.phase !== "lobby") return;
        this.autopiloted = fromAutopilot;
        if (!fromAutopilot) this.options.onStatus("live");
        this.state = { ...s, phase: "countdown", endsAt: now + COUNTDOWN_MS };
        break;
      case "pause":
        if (s.phase !== "question" || s.endsAt === null) return;
        this.pausedAt = now;
        this.state = { ...s, phase: "paused", pausedRemainingMs: Math.max(0, s.endsAt - now), endsAt: null };
        break;
      case "resume": {
        if (s.phase !== "paused" || !s.question) return;
        const shift = now - this.pausedAt;
        this.plans.forEach((p) => (p.at += shift));
        const endsAt = now + (s.pausedRemainingMs ?? 0);
        this.state = { ...s, phase: "question", endsAt, pausedRemainingMs: null };
        const question = toStudentQuestion(s.question, endsAt);
        this.eachStudent(() => ({ type: "question_start", question }));
        break;
      }
      case "reveal":
        if (s.phase !== "question" && s.phase !== "paused") return;
        this.reveal();
        break;
      case "skip":
      case "next":
        if (s.phase === "lobby" || s.phase === "countdown" || s.phase === "finished") return;
        this.goTo((s.question?.index ?? -1) + 1);
        break;
      case "end":
        this.finish();
        break;
    }
    this.emitStaff();
  }

  /* ---------- Actions des élèves ---------- */

  private currentQuestion(questionId: string): LiveQuestion | null {
    const q = this.state.question;
    if (this.state.phase !== "question" || !q || studentQuestionId(q.index) !== questionId) return null;
    return q;
  }

  private elapsedMs(q: LiveQuestion): number {
    return Math.round(q.seconds * 1000 - ((this.state.endsAt ?? this.now()) - this.now()));
  }

  /** Quiz individuel : une seule réponse. Quiz d'équipe : le capitaine valide pour l'équipe. */
  answer(studentId: string, questionId: string, choiceId: string) {
    const q = this.currentQuestion(questionId);
    const st = this.student(studentId);
    const choice = q?.choices.find((c) => c.id === choiceId);
    if (!q || !st || !choice) return;
    if (this.setup.quiz.settings.mode === "team") {
      if (!this.isCaptain(studentId)) return;
      const round = this.round(st.teamId);
      if (!round || round.locked) return;
      this.vote(round, studentId, choiceId);
      this.lock(st.teamId, round, choiceId);
    } else {
      if (st.answer) return;
      this.realAnswers.set(studentId, choiceId);
      st.answer = { label: choice.label, correct: choice.correct, ms: this.elapsedMs(q) };
      this.broadcastAnswersCount();
    }
    this.emitStaff();
  }

  propose(studentId: string, questionId: string, choiceId: string) {
    const q = this.currentQuestion(questionId);
    const st = this.student(studentId);
    const choice = q?.choices.find((c) => c.id === choiceId);
    if (!q || !st || !choice || this.setup.quiz.settings.mode !== "team") return;
    const round = this.round(st.teamId);
    if (!round || round.locked) return;
    this.vote(round, studentId, choiceId);
    st.answer = { label: choice.label, correct: choice.correct, ms: this.elapsedMs(q) };
    this.afterVote(st.teamId, round, st.firstName, choice.label);
    this.emitStaff();
  }

  react(studentId: string, questionId: string, text: string) {
    const st = this.student(studentId);
    if (!this.currentQuestion(questionId) || !st || !(STUDENT_REACTIONS as readonly string[]).includes(text)) return;
    const round = this.round(st.teamId);
    if (!round) return;
    round.reactions.push({ from: initial(st.firstName), text });
    if (round.reactions.length > FEED_MAX) round.reactions.shift();
    const team = this.state.teams.find((t) => t.id === st.teamId);
    if (team) {
      team.feed.push({ author: st.firstName, text });
      if (team.feed.length > FEED_MAX) team.feed.shift();
    }
    this.broadcastTeam(st.teamId);
    this.emitStaff();
  }

  /* ---------- Équipes ---------- */

  private isCaptain(studentId: string): boolean {
    if (this.setup.quiz.settings.teamAnswer !== "captain") return false;
    const teamId = this.student(studentId)?.teamId;
    return this.setup.teams.some((t) => t.id === teamId && t.captainId === studentId);
  }

  private round(teamId: string | null): TeamRound | undefined {
    return teamId ? this.teamRounds.get(teamId) : undefined;
  }

  private vote(round: TeamRound, studentId: string, choiceId: string) {
    for (const voters of round.proposals.values()) {
      const i = voters.indexOf(studentId);
      if (i >= 0) voters.splice(i, 1);
    }
    round.proposals.set(choiceId, [...(round.proposals.get(choiceId) ?? []), studentId]);
  }

  private topProposal(round: TeamRound): string | null {
    return [...round.proposals].filter(([, v]) => v.length > 0).sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? null;
  }

  private lock(teamId: string | null, round: TeamRound, choiceId: string) {
    round.locked = choiceId;
    const q = this.state.question;
    round.lockedMs = q ? this.elapsedMs(q) : 0;
    const team = this.state.teams.find((t) => t.id === teamId);
    if (team) team.status = "validated";
    this.broadcastTeam(teamId);
  }

  /** Après un vote : statut de l'équipe, verrouillage selon la règle du quiz. */
  private afterVote(teamId: string | null, round: TeamRound, author: string, label: string) {
    const team = this.state.teams.find((t) => t.id === teamId);
    if (!team) return;
    const members = this.state.students.filter((x) => x.teamId === team.id && x.presence === "ready");
    const voters = new Set([...round.proposals.values()].flat());
    team.proposals = voters.size;
    team.feed.push({ author, text: this.setup.presetsOnly ? pick(this.rng, BOT_PRESETS) : `Je propose « ${label} »` });
    if (team.feed.length > FEED_MAX) team.feed.shift();
    const rule = this.setup.quiz.settings.teamAnswer;
    const everyone = members.length > 0 && members.every((m) => voters.has(m.id));
    const top = this.topProposal(round);
    if (rule !== "captain" && everyone && top && (rule === "vote" || round.proposals.get(top)?.length === voters.size)) {
      this.lock(team.id, round, top);
      return;
    }
    team.status = everyone ? "vote" : voters.size * 2 >= members.length ? "vote" : "proposals";
    this.broadcastTeam(team.id);
  }

  /* ---------- Déroulé ---------- */

  private goTo(index: number) {
    const question = this.questions[index];
    if (!question) {
      this.finish();
      return;
    }
    const now = this.now();
    const duration = question.seconds * 1000;
    this.plans = new Map();
    this.realAnswers.clear();
    if (this.options.demoBots) {
      for (const player of this.setup.players) {
        const st = this.student(player.id);
        if (st?.presence !== "ready" || this.isReal(player.id)) continue;
        if (this.rng() < 0.12) continue;
        const correct = this.rng() < 0.3 + player.skill * 0.6;
        const right = question.choices.find((c) => c.correct);
        const wrong = shuffle(this.rng, question.choices.filter((c) => !c.correct))[0];
        const choice = correct ? right : (wrong ?? right);
        if (!choice) continue;
        this.plans.set(player.id, { at: now + duration * (0.2 + this.rng() * 0.65 * (1.2 - player.skill)), choiceId: choice.id });
      }
    }
    this.teamRounds = new Map(this.setup.teams.map((t) => [t.id, { proposals: new Map(), reactions: [], locked: null, lockedMs: 0 }]));
    const endsAt = now + duration;
    this.state = {
      ...this.state,
      phase: "question",
      question,
      endsAt,
      pausedRemainingMs: null,
      students: this.state.students.map((x) => ({ ...x, answer: null })),
      teams: this.state.teams.map((t) => ({ ...t, status: "thinking", proposals: 0, feed: [] })),
    };
    const studentQuestion = toStudentQuestion(question, endsAt);
    this.eachStudent(() => ({ type: "question_start", question: studentQuestion }));
    if (this.setup.quiz.settings.mode === "team") this.setup.teams.forEach((t) => this.broadcastTeam(t.id));
    else this.broadcastAnswersCount();
  }

  /** En équipe, chaque membre prend la réponse de l'équipe (validée, sinon la plus votée). */
  private resolveTeams(q: LiveQuestion) {
    if (this.setup.quiz.settings.mode !== "team") return;
    for (const team of this.setup.teams) {
      const round = this.teamRounds.get(team.id);
      if (!round) continue;
      const choiceId = round.locked ?? this.topProposal(round);
      const choice = q.choices.find((c) => c.id === choiceId);
      for (const st of this.state.students) {
        if (st.teamId !== team.id) continue;
        st.answer = choice ? { label: choice.label, correct: choice.correct, ms: round.locked ? round.lockedMs : (st.answer?.ms ?? q.seconds * 1000) } : null;
      }
    }
  }

  private myChoice(studentId: string): string | null {
    if (this.setup.quiz.settings.mode !== "team") return this.realAnswers.get(studentId) ?? null;
    const round = this.round(this.student(studentId)?.teamId ?? null);
    return round ? (round.locked ?? this.topProposal(round)) : null;
  }

  private reveal() {
    const q = this.state.question;
    if (!q) return;
    this.plans.clear();
    this.resolveTeams(q);
    const duration = q.seconds * 1000;
    const students = this.state.students.map((st) => {
      if (!st.answer?.correct) return st;
      this.goodAnswers.set(st.id, (this.goodAnswers.get(st.id) ?? 0) + 1);
      const bonus = this.setup.quiz.settings.speedBonus ? 0.5 + 0.5 * Math.max(0, 1 - st.answer.ms / duration) : 1;
      return { ...st, score: st.score + Math.round(q.points * bonus) };
    });
    const teams = this.state.teams.map((t) => ({ ...t, status: "validated" as const, score: students.filter((st) => st.teamId === t.id).reduce((sum, st) => sum + st.score, 0) }));
    this.state = { ...this.state, phase: "reveal", endsAt: null, pausedRemainingMs: null, students, teams };
    this.revealedAt = this.now();
    const correctId = q.choices.find((c) => c.correct)?.id ?? "";
    const text = explanation(q);
    this.eachStudent((id) => ({ type: "question_end", questionId: studentQuestionId(q.index), correctId, myChoiceId: this.myChoice(id), explanation: text }));
  }

  private finish() {
    if (this.state.phase === "finished") return;
    if (this.state.phase === "question" || this.state.phase === "paused") this.reveal();
    this.state = { ...this.state, phase: "finished", endsAt: null, pausedRemainingMs: null };
    this.finishedAt = this.now();
    if (!this.autopiloted) this.options.onStatus("done");
    this.eachStudent((id) => this.quizEnd(id));
  }

  private quizEnd(studentId: string): LiveEvent | null {
    const me = this.student(studentId);
    if (!me) return null;
    const better = new Set(this.state.students.filter((s) => s.score > me.score).map((s) => s.score)).size;
    return { type: "quiz_end", rank: better + 1, score: this.goodAnswers.get(studentId) ?? 0, total: Math.max(1, this.questions.length) };
  }

  /* ---------- Vues élèves ---------- */

  private lobbyFor(studentId: string): LiveEvent {
    const me = this.student(studentId);
    const team = this.setup.quiz.settings.mode === "team";
    const shown = this.state.students
      .filter((s) => s.id === studentId || (team ? s.teamId === me?.teamId : s.presence === "ready" || s.presence === "loading"))
      .sort((a, b) => Number(b.id === studentId) - Number(a.id === studentId))
      .slice(0, 40);
    return {
      type: "lobby",
      title: this.setup.quiz.title,
      teacher: this.setup.teacherName,
      className: this.setup.quiz.className,
      questionCount: this.questions.length,
      players: shown.map((s) => ({ initial: initial(s.firstName), color: ArchColorSchema.catch("mint").parse(s.tone === "teal" ? "mint" : s.tone), me: s.id === studentId })),
      mode: team ? "team" : "solo",
    };
  }

  private broadcastLobby() {
    this.eachStudent((id) => this.lobbyFor(id));
  }

  private broadcastAnswersCount() {
    const q = this.state.question;
    if (!q) return;
    const ready = this.state.students.filter((s) => s.presence === "ready");
    const event: LiveEvent = { type: "answers_count", questionId: studentQuestionId(q.index), answered: ready.filter((s) => s.answer).length, total: ready.length };
    this.eachStudent(() => event);
  }

  private teamStateFor(studentId: string): LiveEvent | null {
    const q = this.state.question;
    const me = this.student(studentId);
    const team = this.setup.teams.find((t) => t.id === me?.teamId);
    const round = this.round(me?.teamId ?? null);
    if (!q || !team || !round) return null;
    const initials = (ids: string[]) => ids.map((id) => initial(this.student(id)?.firstName ?? "?"));
    return {
      type: "team_state",
      questionId: studentQuestionId(q.index),
      team: team.name,
      captain: this.isCaptain(studentId),
      proposals: [...round.proposals]
        .filter(([, voters]) => voters.length > 0)
        .map(([choiceId, voters]) => ({ choiceId, voters: initials(voters) }))
        .sort((a, b) => b.voters.length - a.voters.length),
      reactions: round.reactions.slice(-FEED_MAX),
      locked: round.locked !== null,
    };
  }

  private broadcastTeam(teamId: string | null) {
    for (const id of this.students.keys()) {
      if (this.student(id)?.teamId !== teamId) continue;
      const event = this.teamStateFor(id);
      if (event) this.sendTo(id, event);
    }
  }

  /** Un élève qui (re)joint en cours de route retrouve l'écran où en est le quiz. */
  private replay(studentId: string, sink: StudentSink) {
    sink(this.lobbyFor(studentId));
    const q = this.state.question;
    if (q && this.state.phase !== "lobby" && this.state.phase !== "countdown") {
      const endsAt = this.state.endsAt ?? this.now() + (this.state.pausedRemainingMs ?? 0);
      sink({ type: "question_start", question: toStudentQuestion(q, this.state.phase === "question" || this.state.phase === "paused" ? endsAt : this.now()) });
      const team = this.teamStateFor(studentId);
      if (team) sink(team);
      if (this.state.phase === "reveal" || this.state.phase === "finished") {
        sink({ type: "question_end", questionId: studentQuestionId(q.index), correctId: q.choices.find((c) => c.correct)?.id ?? "", myChoiceId: this.myChoice(studentId), explanation: explanation(q) });
      }
    }
    if (this.state.phase === "finished") {
      const end = this.quizEnd(studentId);
      if (end) sink(end);
    }
  }

  /* ---------- Horloge ---------- */

  private tick() {
    const now = this.now();
    let changed = false;
    let lobbyChanged = false;
    const s = this.state;

    if (this.options.demoBots) {
      for (const st of s.students) {
        const arrival = this.arrivals.get(st.id);
        if (!arrival || arrival.never || this.isReal(st.id) || now - this.started < arrival.at || st.presence === "ready" || st.presence === "disconnected") continue;
        if (st.presence === "absent") {
          st.presence = "loading";
          st.loading = 10;
          changed = lobbyChanged = true;
        } else {
          const cap = arrival.stall ? 60 : 100;
          st.loading = Math.min(cap, st.loading + 15 + this.rng() * 25);
          if (st.loading >= 100) st.presence = "ready";
          changed = true;
          lobbyChanged ||= st.presence === "ready";
        }
      }
    }

    if (this.options.autopilot && this.pilots === 0 && this.students.size > 0) {
      if (s.phase === "lobby" && this.firstStudentAt !== null && now - this.firstStudentAt >= this.options.autopilotStartMs) {
        this.command("start", true);
        return;
      }
      if (s.phase === "reveal" && this.autopiloted && now - this.revealedAt >= this.options.autopilotNextMs) {
        this.command("next", true);
        return;
      }
    }

    if (s.phase === "countdown" && s.endsAt !== null && now >= s.endsAt) {
      this.goTo(0);
      changed = true;
    } else if (s.phase === "question" && s.question && s.endsAt !== null) {
      const q = s.question;
      let answered = false;
      for (const [id, plan] of this.plans) {
        if (plan.at > now) continue;
        this.plans.delete(id);
        const st = s.students.find((x) => x.id === id);
        const choice = q.choices.find((c) => c.id === plan.choiceId);
        if (!st || !choice || this.isReal(id)) continue;
        this.botAnswer(st, q, choice, now);
        answered = changed = true;
      }
      if (answered && this.setup.quiz.settings.mode !== "team") this.broadcastAnswersCount();
      if (now >= s.endsAt || (this.plans.size === 0 && this.everyoneDone() && now >= s.endsAt - q.seconds * 1000 + MIN_QUESTION_MS)) {
        this.reveal();
        changed = true;
      }
    }
    if (lobbyChanged && (s.phase === "lobby" || s.phase === "countdown")) this.broadcastLobby();
    if (changed) this.emitStaff();
  }

  private botAnswer(st: LiveStudent, q: LiveQuestion, choice: LiveQuestion["choices"][number], now: number) {
    st.answer = { label: choice.label, correct: choice.correct, ms: Math.round(q.seconds * 1000 - ((this.state.endsAt ?? now) - now)) };
    if (this.setup.quiz.settings.mode !== "team") return;
    const round = this.round(st.teamId);
    if (!round || round.locked) return;
    this.vote(round, st.id, choice.id);
    if (this.rng() < 0.35) round.reactions.push({ from: initial(st.firstName), text: pick(this.rng, [...STUDENT_REACTIONS]) });
    if (round.reactions.length > FEED_MAX) round.reactions.shift();
    if (this.isCaptain(st.id)) this.lock(st.teamId, round, choice.id);
    else this.afterVote(st.teamId, round, st.firstName, choice.label);
  }

  /** Tous les présents ont répondu (en équipe : toutes les équipes ont validé). */
  private everyoneDone(): boolean {
    const ready = this.state.students.filter((x) => x.presence === "ready");
    if (ready.length === 0) return false;
    if (this.setup.quiz.settings.mode === "team") {
      const active = new Set(ready.map((x) => x.teamId));
      return [...active].every((teamId) => this.round(teamId)?.locked);
    }
    return ready.every((x) => x.answer);
  }

  dispose() {
    clearInterval(this.timer);
    this.staffListeners.clear();
    this.students.clear();
  }
}
