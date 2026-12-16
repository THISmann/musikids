import { INTERVALS } from "@musikids/music-core/music/intervals";
import type { LiveChannel } from "../ApiClient";
import type { ArchColor, LiveEvent, LiveQuestion } from "../contracts";

/**
 * Simule le professeur et les autres élèves d'un quiz en direct.
 *
 * L'horloge du « serveur » est volontairement décalée de celle de
 * l'appareil : l'écran doit passer par la synchronisation d'horloge pour
 * afficher le bon temps restant, comme avec la vraie API.
 */
const SERVER_CLOCK_SKEW_MS = 2_345;
const QUESTION_MS = 15_000;
const START_DELAY_MS = 1_500;
const COLORS: ArchColor[] = ["mint", "peach", "pink", "sand", "lilac"];
const CLASSMATES = ["N", "I", "A", "J", "M", "S", "E", "T", "R", "C", "O", "P", "U", "V", "Y", "K", "B", "D"];

interface Draft {
  prompt: string;
  choices: string[];
  correct: number;
  explanation: string;
  figure?: LiveQuestion["figure"];
  sequence?: number[][];
}

const SOLO_QUIZ: Draft[] = [
  { prompt: "Combien de temps dure une blanche ?", choices: ["1 temps", "2 temps", "3 temps", "4 temps"], correct: 1, explanation: "La blanche dure 2 temps.", figure: { kind: "rhythm", symbol: "n-h" } },
  { prompt: "Quelle est cette note ?", choices: ["Do", "Mi", "Sol", "Si"], correct: 2, explanation: "Sur la 2ᵉ ligne, c'est le Sol.", figure: { kind: "staff", clef: "treble", note: "G4" } },
  { prompt: "Combien de temps dure une ronde ?", choices: ["1 temps", "2 temps", "3 temps", "4 temps"], correct: 3, explanation: "La ronde dure 4 temps.", figure: { kind: "rhythm", symbol: "n-w" } },
  { prompt: "Ce son est-il aigu ou grave ?", choices: ["Aigu", "Grave"], correct: 0, explanation: "C'était un Do très aigu.", sequence: [[84]] },
  { prompt: "2 croches durent…", choices: ["½ temps", "1 temps", "2 temps"], correct: 1, explanation: "2 croches = 1 noire = 1 temps.", figure: { kind: "rhythm", symbol: "n-8" } },
];

const TEAM_IDS = ["M3", "P4", "P5", "P8"];
const TEAM_QUIZ: Draft[] = [
  [60, "P5"], [62, "M3"], [57, "P8"], [64, "P4"],
].map(([root, id]) => {
  const target = INTERVALS.find((i) => i.id === id);
  const options = INTERVALS.filter((i) => TEAM_IDS.includes(i.id));
  return {
    prompt: "Quel intervalle ?",
    choices: options.map((o) => o.label),
    correct: options.findIndex((o) => o.id === id),
    explanation: `C'était une ${target?.label.toLowerCase() ?? ""}.`,
    sequence: [[root as number], [(root as number) + (target?.semitones ?? 0)]],
  };
});

type Timer = ReturnType<typeof setTimeout>;

export class LiveSimulator implements LiveChannel {
  private readonly listeners = new Set<(event: LiveEvent) => void>();
  private readonly timers: Timer[] = [];
  private readonly drafts: Draft[];
  private readonly team: boolean;
  private readonly myInitial: string;
  private myChoices = new Map<string, string>();
  private teamProposals = new Map<string, Map<string, string[]>>();
  private teamReactions = new Map<string, { from: string; text: string }[]>();
  private lockedTeam = new Set<string>();
  private score = 0;
  private closed = false;

  constructor(quizId: string, myInitial: string) {
    this.team = quizId.startsWith("team-");
    this.drafts = this.team ? TEAM_QUIZ : SOLO_QUIZ;
    this.myInitial = myInitial;
    this.later(300, () => this.lobby());
    this.later(5_000, () => this.question(0));
  }

  private serverNow() {
    return Date.now() + SERVER_CLOCK_SKEW_MS;
  }

  private later(ms: number, fn: () => void) {
    this.timers.push(setTimeout(() => !this.closed && fn(), ms));
  }

  private emit(event: LiveEvent) {
    this.listeners.forEach((l) => l(event));
  }

  private lobby() {
    const players = [
      { initial: this.myInitial, color: "mint" as ArchColor, me: true },
      ...CLASSMATES.slice(0, this.team ? 2 : 10).map((initial, i) => ({ initial, color: COLORS[(i + 1) % COLORS.length] ?? "mint", me: false })),
    ];
    this.emit({
      type: "lobby",
      title: this.team ? "Les intervalles" : "Quiz du jeudi",
      teacher: "M. Martin",
      className: "Initiation 1",
      questionCount: this.drafts.length,
      players,
      mode: this.team ? "team" : "solo",
    });
  }

  private question(index: number) {
    const draft = this.drafts[index];
    if (!draft) {
      this.emit({ type: "quiz_end", rank: this.score >= this.drafts.length - 1 ? 1 : 3, score: this.score, total: this.drafts.length });
      return;
    }
    const id = `q${index}`;
    const startsAt = this.serverNow() + START_DELAY_MS;
    const question: LiveQuestion = {
      id,
      index,
      total: this.drafts.length,
      prompt: draft.prompt,
      choices: draft.choices.map((label, i) => ({ id: `${id}-${i}`, label })),
      startsAt,
      endsAt: startsAt + QUESTION_MS,
      ...(draft.figure ? { figure: draft.figure } : {}),
      ...(draft.sequence ? { sequence: draft.sequence } : {}),
    };
    this.emit({ type: "question_start", question });

    if (this.team) {
      this.teamProposals.set(id, new Map());
      this.teamReactions.set(id, []);
      this.emitTeam(id);
      this.later(START_DELAY_MS + 3_000, () => this.teammate(id, "N", draft.correct));
      this.later(START_DELAY_MS + 5_500, () => this.teammate(id, "I", (draft.correct + 1) % draft.choices.length, "Réécoute !"));
      if (index % 2 === 1) this.later(START_DELAY_MS + 11_000, () => this.captainLocks(id));
    } else {
      const total = 24;
      for (let k = 1; k <= 6; k++) {
        this.later(START_DELAY_MS + k * 2_000, () => this.emit({ type: "answers_count", questionId: id, answered: Math.min(total, k * 4 - 1), total }));
      }
    }

    this.later(START_DELAY_MS + QUESTION_MS, () => {
      const mine = this.myChoices.get(id) ?? null;
      const correctId = `${id}-${draft.correct}`;
      if (mine === correctId) this.score++;
      this.emit({ type: "question_end", questionId: id, correctId, myChoiceId: mine, explanation: draft.explanation });
      this.later(4_000, () => this.question(index + 1));
    });
  }

  private teammate(questionId: string, initial: string, choice: number, reaction?: string) {
    this.vote(questionId, initial, `${questionId}-${choice}`);
    if (reaction) this.teamReactions.get(questionId)?.push({ from: initial, text: reaction });
    this.emitTeam(questionId);
  }

  private vote(questionId: string, initial: string, choiceId: string) {
    const proposals = this.teamProposals.get(questionId);
    if (!proposals || this.lockedTeam.has(questionId)) return;
    for (const voters of proposals.values()) {
      const i = voters.indexOf(initial);
      if (i >= 0) voters.splice(i, 1);
    }
    proposals.set(choiceId, [...(proposals.get(choiceId) ?? []), initial]);
  }

  private emitTeam(questionId: string) {
    const index = Number(questionId.slice(1));
    this.emit({
      type: "team_state",
      questionId,
      team: "Les Croches",
      captain: index % 2 === 0,
      proposals: [...(this.teamProposals.get(questionId) ?? new Map<string, string[]>())]
        .filter(([, voters]) => voters.length > 0)
        .map(([choiceId, voters]) => ({ choiceId, voters }))
        .sort((a, b) => b.voters.length - a.voters.length),
      reactions: this.teamReactions.get(questionId) ?? [],
      locked: this.lockedTeam.has(questionId),
    });
  }

  onEvent(listener: (event: LiveEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ping() {
    const latency = 30 + Math.random() * 90;
    return new Promise<number>((resolve) => {
      setTimeout(() => {
        const serverTime = this.serverNow();
        setTimeout(() => resolve(serverTime), latency / 2);
      }, latency / 2);
    });
  }

  answer(questionId: string, choiceId: string) {
    if (this.team) {
      // Seul le capitaine valide pour l'équipe ; la réponse est alors verrouillée.
      if (Number(questionId.slice(1)) % 2 !== 0 || this.lockedTeam.has(questionId)) return;
      this.lockedTeam.add(questionId);
      this.emitTeam(questionId);
    }
    if (!this.myChoices.has(questionId) || this.team) this.myChoices.set(questionId, choiceId);
  }

  /** Sur les questions impaires, le capitaine (simulé) valide la proposition majoritaire. */
  private captainLocks(questionId: string) {
    const top = [...(this.teamProposals.get(questionId) ?? [])].sort((a, b) => b[1].length - a[1].length)[0];
    if (top && !this.lockedTeam.has(questionId)) {
      this.myChoices.set(questionId, top[0]);
      this.lockedTeam.add(questionId);
      this.emitTeam(questionId);
    }
  }

  propose(questionId: string, choiceId: string) {
    this.vote(questionId, this.myInitial, choiceId);
    this.emitTeam(questionId);
  }

  react(questionId: string, text: string) {
    this.teamReactions.get(questionId)?.push({ from: this.myInitial, text });
    this.emitTeam(questionId);
  }

  close() {
    this.closed = true;
    this.timers.forEach(clearTimeout);
    this.listeners.clear();
  }
}
