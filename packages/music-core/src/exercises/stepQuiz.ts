import { DEGREES, degreeName, formatNote, type NamingSystem, noteRange, parseNote } from "../music/notes";
import { pick, type Rng, shuffle } from "../music/random";
import type { Clef } from "../music/staff";
import { STEP_QUIZ_LENGTH } from "./scoring";

/**
 * Quiz d'étape (écrans 3.5 à 3.7) : 10 questions tirées dans une banque,
 * nouveau tirage à chaque essai. Une banque mélange des questions écrites
 * par l'équipe pédagogique et des questions générées (lecture de notes).
 */
export type RhythmSymbol = "n-q" | "n-h" | "n-w" | "n-8";

export type Figure =
  | { readonly kind: "rhythm"; readonly symbol: RhythmSymbol }
  | { readonly kind: "staff"; readonly clef: Clef; readonly note: string };

export interface QuizChoice {
  readonly id: string;
  readonly label?: string;
  readonly figure?: Figure;
}

export interface QuizQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly figure?: Figure;
  readonly choices: readonly QuizChoice[];
  readonly answerId: string;
  /** Notion travaillée, pour le bilan « À revoir : … ». */
  readonly topic: string;
}

export type QuestionGenerator = { readonly kind: "staff-naming"; readonly clef: Clef; readonly low: string; readonly high: string };

export interface QuestionBank {
  readonly questions: readonly QuizQuestion[];
  readonly generators: readonly QuestionGenerator[];
}

function generate(rng: Rng, gen: QuestionGenerator, naming: NamingSystem, index: number): QuizQuestion {
  const target = pick(rng, noteRange(parseNote(gen.low), parseNote(gen.high)));
  const distractors = shuffle(rng, DEGREES.filter((d) => d !== target.degree)).slice(0, 3);
  return {
    id: `gen-${index}`,
    prompt: "Quelle est cette note ?",
    figure: { kind: "staff", clef: gen.clef, note: formatNote(target) },
    choices: shuffle(rng, [target.degree, ...distractors]).map((d) => ({ id: String(d), label: degreeName(d, naming) })),
    answerId: String(target.degree),
    topic: "la lecture des notes",
  };
}

export function buildStepQuiz(rng: Rng, bank: QuestionBank, naming: NamingSystem): QuizQuestion[] {
  const written = shuffle(rng, bank.questions).slice(0, STEP_QUIZ_LENGTH);
  const quiz: QuizQuestion[] = written.map((q) => ({ ...q, choices: shuffle(rng, q.choices) }));
  let i = 0;
  while (quiz.length < STEP_QUIZ_LENGTH && bank.generators.length > 0) {
    quiz.push(generate(rng, pick(rng, bank.generators), naming, i++));
  }
  if (quiz.length < STEP_QUIZ_LENGTH) throw new Error("Banque de questions trop petite");
  return shuffle(rng, quiz);
}

/** Notions à revoir, dans l'ordre d'apparition, avec les numéros de question. */
export function topicsToReview(quiz: readonly QuizQuestion[], answers: readonly string[]): string[] {
  const byTopic = new Map<string, number[]>();
  quiz.forEach((q, i) => {
    if (answers[i] !== q.answerId) byTopic.set(q.topic, [...(byTopic.get(q.topic) ?? []), i + 1]);
  });
  return [...byTopic].map(([topic, nums]) =>
    nums.length === 1 ? `${topic} (question ${nums[0] ?? ""})` : `${topic} (questions ${nums.slice(0, -1).join(", ")} et ${nums.at(-1) ?? ""})`,
  );
}
