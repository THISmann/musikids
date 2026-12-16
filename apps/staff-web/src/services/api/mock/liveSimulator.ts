import { dictationLevel, generateMelody } from "@musikids/music-core/exercises/dictation";
import { generateEarQuestion } from "@musikids/music-core/exercises/earTraining";
import { generateNamingQuestion, namingLevel } from "@musikids/music-core/exercises/noteNaming";
import { DEGREES, degreeName, formatNote, midiNumber, transposeDiatonic, type Note } from "@musikids/music-core/music/notes";
import { createRng, pick, randomInt, shuffle, type Rng } from "@musikids/music-core/music/random";
import { LiveStateSchema, type LiveCommand, type LiveQuestion, type LiveState, type Quiz, type QuizBlock } from "../contracts/quiz";
import type { LiveControl } from "../ApiClient";
import { hashSeed } from "./seed/teaching";

/**
 * Simulateur de quiz en direct, pour la démonstration. Il joue le rôle du
 * serveur temps réel : des élèves virtuels rejoignent la salle, répondent
 * avec un temps de réaction et une réussite liés à leur niveau, et les
 * salons d'équipe s'animent. Un seul moteur par quiz est partagé entre
 * l'écran de pilotage et l'écran de projection (même onglet ou autre
 * fenêtre, via `BroadcastChannel`).
 */
export interface LivePlayer {
  id: string;
  firstName: string;
  tone: string;
  teamId: string | null;
  skill: number;
}

export interface LiveSetup {
  quiz: Quiz;
  players: LivePlayer[];
  teams: { id: string; name: string; color: string; captainId: string | null }[];
  presetsOnly: boolean;
  onStatus: (status: "live" | "done") => void;
}

const TICK_MS = 250;
const COUNTDOWN_MS = 3000;
const PRESETS = ["Je pense que c'est ça", "Réécoute !", "On vote ?", "D'accord !", "Bravo !"];
const KIND_LABELS: Record<QuizBlock["kind"], string> = {
  interval: "Intervalles",
  duration: "Durées",
  naming: "Lecture de notes",
  dictation: "Dictée",
  clapback: "Rythme",
  truefalse: "Vrai ou faux",
  canon: "Canon",
};

/* ---------- Génération des questions ---------- */

function choices(rng: Rng, correct: string, others: string[]) {
  return shuffle(rng, [correct, ...others.filter((o) => o !== correct).slice(0, 3)]).map((label, i) => ({
    id: `c${String(i)}`,
    label,
    correct: label === correct,
  }));
}

function makeQuestion(rng: Rng, block: QuizBlock, index: number, total: number, n: number): LiveQuestion {
  const base = {
    index,
    total,
    kind: block.kind,
    kindLabel: KIND_LABELS[block.kind],
    figure: null,
    staff: null,
    audio: null,
    seconds: block.seconds,
    points: block.points,
  } satisfies Partial<LiveQuestion>;

  switch (block.kind) {
    case "interval": {
      const ear = generateEarQuestion(rng, "intervals", "latin");
      return {
        ...base,
        prompt: ear.prompt,
        hint: "Chante les deux notes dans ta tête : la quinte, c'est le début de « Ah ! vous dirai-je ».",
        choices: ear.choices.map((c) => ({ id: c.id, label: c.label, correct: c.id === ear.answerId })),
        audio: ear.sequence.map((g) => [...g]),
      };
    }
    case "duration": {
      const figure = pick(rng, [
        { fig: "n-h" as const, name: "une blanche", answer: "2 temps" },
        { fig: "n-w" as const, name: "une ronde", answer: "4 temps" },
        { fig: "n-q" as const, name: "une noire", answer: "1 temps" },
      ]);
      return {
        ...base,
        prompt: `Combien de temps dure ${figure.name} ?`,
        hint: "Indice : la blanche a une tige et une tête vide, la ronde n'a pas de tige.",
        choices: ["1 temps", "2 temps", "3 temps", "4 temps"].map((label, i) => ({ id: `c${String(i)}`, label, correct: label === figure.answer })),
        figure: figure.fig,
      };
    }
    case "naming": {
      const [note] = generateNamingQuestion(rng, namingLevel("treble-2"), 1) as [Note];
      const correct = degreeName(note.degree, "latin");
      return {
        ...base,
        prompt: "Quelle est cette note ?",
        hint: "Repère le Sol sur la 2ᵉ ligne, puis compte les lignes et les interlignes.",
        choices: choices(rng, correct, shuffle(rng, DEGREES.map((d) => degreeName(d, "latin")))),
        staff: { clef: "treble", notes: [formatNote(note)] },
      };
    }
    case "dictation": {
      const melody = generateMelody(rng, dictationLevel("d1"));
      const label = (notes: Note[]) => notes.map((x) => degreeName(x.degree, "latin")).join(" · ");
      const variants = [1, -1, 2].map((shift, i) => label(melody.map((x, k) => (k === 1 + (i % 2) ? transposeDiatonic(x, shift) : x))));
      return {
        ...base,
        prompt: "Quelle mélodie entends-tu ?",
        hint: "La première note est un Do. Monte-t-on ou descend-on ensuite ?",
        choices: choices(rng, label(melody), variants),
        audio: melody.map((x) => [midiNumber(x)]),
      };
    }
    case "clapback": {
      const count = randomInt(rng, 3, 6);
      return {
        ...base,
        prompt: "Combien de sons entends-tu ?",
        hint: "Tape doucement dans ta main à chaque son.",
        choices: ["3", "4", "5", "6"].map((label, i) => ({ id: `c${String(i)}`, label: `${label} sons`, correct: Number(label) === count })),
        audio: Array.from({ length: count }, () => [72]),
      };
    }
    case "truefalse": {
      const statements: [string, boolean][] = [
        ["Une ronde dure 4 temps.", true],
        ["La clé de fa se place sur la 2ᵉ ligne.", false],
        ["Une blanche vaut deux noires.", true],
        ["Do-Sol est une quarte.", false],
      ];
      const [prompt, truth] = statements[n % statements.length] as [string, boolean];
      return {
        ...base,
        prompt,
        hint: "Réfléchis à ce qu'on a vu à l'étape 7.",
        choices: [
          { id: "c0", label: "Vrai", correct: truth },
          { id: "c1", label: "Faux", correct: !truth },
        ],
      };
    }
    case "canon": {
      const first = n % 2 === 0;
      return {
        ...base,
        prompt: first ? "Dans un canon à 3 voix de 4 mesures, à quelle mesure entre la voix 2 ?" : "Que fait ta voix quand les autres entrent ?",
        hint: "Chaque voix attend que la précédente ait chanté une phrase.",
        choices: first
          ? ["Mesure 3", "Mesure 5", "Mesure 7", "Mesure 9"].map((label, i) => ({ id: `c${String(i)}`, label, correct: i === 1 }))
          : ["Je continue", "Je m'arrête", "Je recommence", "Je chante plus fort"].map((label, i) => ({ id: `c${String(i)}`, label, correct: i === 0 })),
      };
    }
  }
}

export function buildQuestions(quiz: Quiz): LiveQuestion[] {
  const rng = createRng(hashSeed(quiz.id));
  const total = quiz.blocks.reduce((sum, b) => sum + b.count, 0);
  const out: LiveQuestion[] = [];
  for (const block of quiz.blocks) {
    for (let n = 0; n < block.count; n++) out.push(makeQuestion(rng, block, out.length, total, n));
  }
  return out;
}

/* ---------- Moteur ---------- */

interface Plan {
  at: number;
  choiceId: string;
}

class LiveEngine {
  private state: LiveState;
  private readonly questions: LiveQuestion[];
  private readonly setup: LiveSetup;
  private readonly rng: Rng;
  private readonly listeners = new Set<(state: LiveState) => void>();
  private readonly arrivals = new Map<string, { at: number; stall: boolean; never: boolean }>();
  private plans = new Map<string, Plan>();
  private pausedAt = 0;
  private timer: ReturnType<typeof setInterval>;
  private readonly channel: BroadcastChannel | null;
  private readonly started = Date.now();

  constructor(setup: LiveSetup) {
    this.setup = setup;
    this.rng = createRng(hashSeed(`${setup.quiz.id}:${String(Date.now())}`));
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
    this.channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName(setup.quiz.id));
    if (this.channel) {
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        if (isHello(event.data)) this.channel?.postMessage({ type: "state", state: structuredClone(this.state) });
      };
    }
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  subscribe(listener: (state: LiveState) => void): () => void {
    this.listeners.add(listener);
    listener(structuredClone(this.state));
    return () => this.listeners.delete(listener);
  }

  /** L'état interne reste modifiable ; les abonnés reçoivent une copie figée. */
  private emit() {
    const snapshot = structuredClone(this.state);
    this.listeners.forEach((l) => l(snapshot));
    this.channel?.postMessage({ type: "state", state: snapshot });
  }

  command(command: LiveCommand) {
    const now = Date.now();
    const s = this.state;
    switch (command) {
      case "start":
        if (s.phase !== "lobby") return;
        this.setup.onStatus("live");
        this.state = { ...s, phase: "countdown", endsAt: now + COUNTDOWN_MS };
        break;
      case "pause":
        if (s.phase !== "question" || s.endsAt === null) return;
        this.pausedAt = now;
        this.state = { ...s, phase: "paused", pausedRemainingMs: Math.max(0, s.endsAt - now), endsAt: null };
        break;
      case "resume": {
        if (s.phase !== "paused") return;
        const shift = now - this.pausedAt;
        this.plans.forEach((p) => (p.at += shift));
        this.state = { ...s, phase: "question", endsAt: now + (s.pausedRemainingMs ?? 0), pausedRemainingMs: null };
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
    this.emit();
  }

  private goTo(index: number) {
    const question = this.questions[index];
    if (!question) {
      this.finish();
      return;
    }
    const now = Date.now();
    const duration = question.seconds * 1000;
    this.plans = new Map();
    for (const player of this.setup.players) {
      const st = this.state.students.find((x) => x.id === player.id);
      if (st?.presence !== "ready") continue;
      if (this.rng() < 0.12) continue;
      const correct = this.rng() < 0.3 + player.skill * 0.6;
      const right = question.choices.find((c) => c.correct);
      const wrong = shuffle(this.rng, question.choices.filter((c) => !c.correct))[0];
      const choice = correct ? right : (wrong ?? right);
      if (!choice) continue;
      this.plans.set(player.id, { at: now + duration * (0.2 + this.rng() * 0.65 * (1.2 - player.skill)), choiceId: choice.id });
    }
    this.state = {
      ...this.state,
      phase: "question",
      question,
      endsAt: now + duration,
      pausedRemainingMs: null,
      students: this.state.students.map((x) => ({ ...x, answer: null })),
      teams: this.state.teams.map((t) => ({ ...t, status: "thinking", proposals: 0, feed: [] })),
    };
  }

  private reveal() {
    const q = this.state.question;
    if (!q) return;
    this.plans.clear();
    const duration = q.seconds * 1000;
    const students = this.state.students.map((st) => {
      if (!st.answer?.correct) return st;
      const bonus = this.setup.quiz.settings.speedBonus ? 0.5 + 0.5 * Math.max(0, 1 - st.answer.ms / duration) : 1;
      return { ...st, score: st.score + Math.round(q.points * bonus) };
    });
    const teams = this.state.teams.map((t) => ({
      ...t,
      status: "validated" as const,
      score: students.filter((st) => st.teamId === t.id).reduce((sum, st) => sum + st.score, 0),
    }));
    this.state = { ...this.state, phase: "reveal", endsAt: null, pausedRemainingMs: null, students, teams };
  }

  private finish() {
    if (this.state.phase === "finished") return;
    if (this.state.phase === "question" || this.state.phase === "paused") this.reveal();
    this.state = { ...this.state, phase: "finished", endsAt: null, pausedRemainingMs: null };
    this.setup.onStatus("done");
  }

  private tick() {
    const now = Date.now();
    let changed = false;
    const s = this.state;

    for (const st of s.students) {
      const arrival = this.arrivals.get(st.id);
      if (!arrival || arrival.never || now - this.started < arrival.at || st.presence === "ready") continue;
      if (st.presence === "absent") {
        st.presence = "loading";
        st.loading = 10;
        changed = true;
      } else if (st.presence === "loading") {
        const cap = arrival.stall ? 60 : 100;
        st.loading = Math.min(cap, st.loading + 15 + this.rng() * 25);
        if (st.loading >= 100) st.presence = "ready";
        changed = true;
      }
    }

    if (s.phase === "countdown" && s.endsAt !== null && now >= s.endsAt) {
      this.goTo(0);
      changed = true;
    } else if (s.phase === "question" && s.question && s.endsAt !== null) {
      const q = s.question;
      for (const [id, plan] of this.plans) {
        if (plan.at > now) continue;
        this.plans.delete(id);
        const st = s.students.find((x) => x.id === id);
        const choice = q.choices.find((c) => c.id === plan.choiceId);
        if (!st || !choice) continue;
        st.answer = { label: choice.label, correct: choice.correct, ms: Math.round(q.seconds * 1000 - (s.endsAt - now)) };
        this.teamReaction(st.teamId, st.firstName, choice.label);
        changed = true;
      }
      const ready = s.students.filter((x) => x.presence === "ready").length;
      const answered = s.students.filter((x) => x.answer).length;
      if (now >= s.endsAt || (this.plans.size === 0 && answered >= ready && ready > 0 && now >= s.endsAt - q.seconds * 1000 + 4000)) {
        this.reveal();
        changed = true;
      }
    }
    if (changed) this.emit();
  }

  private teamReaction(teamId: string | null, author: string, label: string) {
    const team = this.state.teams.find((t) => t.id === teamId);
    if (!team) return;
    const members = this.state.students.filter((x) => x.teamId === team.id && x.presence === "ready");
    const answered = members.filter((x) => x.answer).length;
    team.proposals = answered;
    team.feed.push({ author, text: this.setup.presetsOnly ? pick(this.rng, PRESETS) : `Je propose « ${label} »` });
    if (team.feed.length > 12) team.feed.shift();
    const captain = this.setup.teams.find((t) => t.id === team.id)?.captainId;
    const captainAnswered = members.some((x) => x.id === captain && x.answer);
    team.status = answered >= members.length || (this.setup.quiz.settings.teamAnswer === "captain" && captainAnswered) ? "validated" : answered * 2 >= members.length ? "vote" : "proposals";
  }

  dispose() {
    clearInterval(this.timer);
    this.listeners.clear();
    this.channel?.close();
  }
}

/* ---------- Registre et poignées ---------- */

const engines = new Map<string, LiveEngine>();

function channelName(quizId: string) {
  return `musikids-live-${quizId}`;
}

function isHello(data: unknown): boolean {
  return typeof data === "object" && data !== null && (data as { type?: unknown }).type === "hello";
}

export function getOrCreateEngine(quizId: string, create: () => Promise<LiveSetup>): Promise<LiveEngine> {
  const existing = engines.get(quizId);
  if (existing) return Promise.resolve(existing);
  return create().then((setup) => {
    const again = engines.get(quizId);
    if (again) return again;
    const engine = new LiveEngine({
      ...setup,
      onStatus: (status) => {
        setup.onStatus(status);
        if (status === "done") setTimeout(() => {
          engine.dispose();
          engines.delete(quizId);
        }, 60_000);
      },
    });
    engines.set(quizId, engine);
    return engine;
  });
}

export function hasEngine(quizId: string): boolean {
  return engines.has(quizId);
}

/** Poignée de pilotage (ou d'écran) branchée sur un moteur local. */
export class LocalLiveControl implements LiveControl {
  private engine: LiveEngine | null = null;
  private readonly listeners = new Set<(state: LiveState) => void>();
  private unsubscribe: (() => void) | null = null;
  private readonly queue: LiveCommand[] = [];
  private closed = false;
  private readonly readOnly: boolean;

  constructor(engine: Promise<LiveEngine>, readOnly: boolean) {
    this.readOnly = readOnly;
    void engine.then(
      (e) => {
        if (this.closed) return;
        this.engine = e;
        this.unsubscribe = e.subscribe((state) => this.listeners.forEach((l) => l(state)));
        this.queue.splice(0).forEach((c) => e.command(c));
      },
      () => undefined,
    );
  }

  onState(listener: (state: LiveState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ping() {
    return new Promise<number>((resolve) => setTimeout(() => resolve(Date.now()), 8 + Math.random() * 30));
  }

  send(command: LiveCommand) {
    if (this.readOnly) return;
    if (this.engine) this.engine.command(command);
    else this.queue.push(command);
  }

  close() {
    this.closed = true;
    this.unsubscribe?.();
    this.listeners.clear();
  }
}

/** Écran de projection ouvert dans une autre fenêtre : reçoit l'état diffusé. */
export class BroadcastLiveViewer implements LiveControl {
  private readonly channel: BroadcastChannel | null;
  private readonly listeners = new Set<(state: LiveState) => void>();

  constructor(quizId: string) {
    this.channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(channelName(quizId));
    if (this.channel) {
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data as { type?: unknown; state?: unknown };
        if (data.type !== "state") return;
        const parsed = LiveStateSchema.safeParse(data.state);
        if (parsed.success && parsed.data.quizId === quizId) this.listeners.forEach((l) => l(parsed.data));
      };
      this.channel.postMessage({ type: "hello" });
    }
  }

  onState(listener: (state: LiveState) => void) {
    this.listeners.add(listener);
    this.channel?.postMessage({ type: "hello" });
    return () => this.listeners.delete(listener);
  }

  ping() {
    return Promise.resolve(Date.now());
  }

  send() {
    /* écran en lecture seule */
  }

  close() {
    this.listeners.clear();
    this.channel?.close();
  }
}
