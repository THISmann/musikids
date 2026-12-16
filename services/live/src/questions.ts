import type { LiveQuestion as StaffQuestion, Quiz, QuizBlock } from "@musikids/contracts/staff/quiz";
import type { LiveQuestion as StudentQuestion } from "@musikids/contracts/student/contracts";
import { hashSeed } from "@musikids/demo-data/staff/teaching";
import { dictationLevel, generateMelody } from "@musikids/music-core/exercises/dictation";
import { generateEarQuestion } from "@musikids/music-core/exercises/earTraining";
import { generateNamingQuestion, namingLevel } from "@musikids/music-core/exercises/noteNaming";
import { DEGREES, degreeName, formatNote, midiNumber, transposeDiatonic, type Note } from "@musikids/music-core/music/notes";
import { createRng, pick, randomInt, shuffle, type Rng } from "@musikids/music-core/music/random";

/**
 * Génération des questions d'un quiz en direct à partir de ses blocs, et
 * vue « élève » d'une question (sans la bonne réponse). Les questions sont
 * déterministes pour un quiz donné : un redémarrage du service redonne les
 * mêmes questions.
 */

const KIND_LABELS: Record<QuizBlock["kind"], string> = {
  interval: "Intervalles",
  duration: "Durées",
  naming: "Lecture de notes",
  dictation: "Dictée",
  clapback: "Rythme",
  truefalse: "Vrai ou faux",
  canon: "Canon",
};

function choices(rng: Rng, correct: string, others: string[]) {
  return shuffle(rng, [correct, ...others.filter((o) => o !== correct).slice(0, 3)]).map((label, i) => ({ id: `c${String(i)}`, label, correct: label === correct }));
}

function makeQuestion(rng: Rng, block: QuizBlock, index: number, total: number, n: number): StaffQuestion {
  const base = { index, total, kind: block.kind, kindLabel: KIND_LABELS[block.kind], figure: null, staff: null, audio: null, seconds: block.seconds, points: block.points } satisfies Partial<StaffQuestion>;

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

export function buildQuestions(quiz: Quiz): StaffQuestion[] {
  const rng = createRng(hashSeed(quiz.id));
  const total = quiz.blocks.reduce((sum, b) => sum + b.count, 0);
  const out: StaffQuestion[] = [];
  for (const block of quiz.blocks) {
    for (let n = 0; n < block.count; n++) out.push(makeQuestion(rng, block, out.length, total, n));
  }
  return out;
}

export function studentQuestionId(index: number): string {
  return `q${String(index)}`;
}

/** Question telle que l'élève la reçoit : jamais le drapeau `correct`. */
export function toStudentQuestion(q: StaffQuestion, endsAt: number): StudentQuestion {
  const note = q.staff?.notes[0];
  const figure = q.figure ? { kind: "rhythm" as const, symbol: q.figure } : q.staff && note ? { kind: "staff" as const, clef: q.staff.clef, note } : undefined;
  return {
    id: studentQuestionId(q.index),
    index: q.index,
    total: q.total,
    prompt: q.prompt.slice(0, 200),
    ...(figure ? { figure } : {}),
    ...(q.audio ? { sequence: q.audio.slice(0, 8).map((g) => g.slice(0, 4)) } : {}),
    choices: q.choices.slice(0, 4).map((c) => ({ id: c.id, label: c.label.slice(0, 60) })),
    startsAt: endsAt - q.seconds * 1000,
    endsAt,
  };
}

export function explanation(q: StaffQuestion): string {
  const right = q.choices.find((c) => c.correct);
  return right ? `Bonne réponse : ${right.label}.` : "";
}
