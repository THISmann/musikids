import { describe, expect, it } from "vitest";
import {
  clapbackStars,
  compensateLatency,
  expectedAttacksMs,
  gradeTaps,
  gradeTwoHands,
  toleranceMs,
} from "./exercises/clapback";
import { dictationLevel, generateMelody, gradeDictation } from "./exercises/dictation";
import { generateNamingQuestion, gradeNaming, namingLevel } from "./exercises/noteNaming";
import { quizPassed, quizStars } from "./exercises/scoring";
import { buildStepQuiz, topicsToReview, type QuizQuestion } from "./exercises/stepQuiz";
import { estimateClockOffset, remainingMs } from "./live/clockSync";
import { diatonicIndex, frequency, noteName, parseNote, sameNote } from "./music/notes";
import { createRng } from "./music/random";
import { attackBeats, scaleRhythm } from "./music/rhythm";
import { ledgerSteps, noteAtStep, staffStep, stemUp, stepToY, yToStep } from "./music/staff";

describe("notes", () => {
  it("calcule les fréquences de référence", () => {
    expect(frequency(parseNote("A4"))).toBeCloseTo(440);
    expect(frequency(parseNote("C4"))).toBeCloseTo(261.63, 1);
  });

  it("nomme les notes dans les deux systèmes", () => {
    expect(noteName(parseNote("G4"), "latin")).toBe("Sol");
    expect(noteName(parseNote("G4"), "letters")).toBe("G");
  });

  it("refuse une notation invalide", () => {
    expect(() => parseNote("H4")).toThrow();
  });
});

describe("portée", () => {
  it("place Mi4 sur la 1re ligne en clé de sol et Sol2 en clé de fa", () => {
    expect(staffStep(parseNote("E4"), "treble")).toBe(0);
    expect(staffStep(parseNote("G2"), "bass")).toBe(0);
    expect(staffStep(parseNote("F5"), "treble")).toBe(8);
    expect(staffStep(parseNote("F3"), "bass")).toBe(6);
  });

  it("ajoute une ligne supplémentaire pour le Do du milieu", () => {
    const step = staffStep(parseNote("C4"), "treble");
    expect(step).toBe(-2);
    expect(ledgerSteps(step)).toEqual([-2]);
    expect(ledgerSteps(staffStep(parseNote("C6"), "treble"))).toEqual([10, 12]);
    expect(ledgerSteps(4)).toEqual([]);
  });

  it("convertit pas et ordonnées dans les deux sens", () => {
    for (let step = -4; step <= 12; step++) {
      expect(yToStep(stepToY(step, 88, 13), 88, 13)).toBe(step);
    }
    expect(sameNote(noteAtStep(4, "treble"), parseNote("B4"))).toBe(true);
  });

  it("oriente la hampe selon la 3e ligne", () => {
    expect(stemUp(3)).toBe(true);
    expect(stemUp(4)).toBe(false);
  });
});

describe("rythme", () => {
  it("ignore les silences et les notes liées", () => {
    expect(
      attackBeats([
        { kind: "note", beats: 1 },
        { kind: "rest", beats: 1 },
        { kind: "note", beats: 1 },
        { kind: "note", beats: 1, tied: true },
      ]),
    ).toEqual([0, 2]);
  });

  it("génère les versions croche et blanche", () => {
    expect(scaleRhythm([{ kind: "note", beats: 1 }], 0.5)[0]?.beats).toBe(0.5);
  });
});

describe("clapback", () => {
  const quarters = [1, 1, 1, 1].map((beats) => ({ kind: "note" as const, beats }));

  it("plafonne la tolérance à 25 % de la plus petite valeur", () => {
    expect(toleranceMs("beginner", quarters, 60)).toBe(120);
    const sixteenths = [0.25, 0.25].map((beats) => ({ kind: "note" as const, beats }));
    expect(toleranceMs("beginner", sixteenths, 120)).toBeCloseTo(31.25);
  });

  it("classe les frappes juste, presque, oubliée et en trop", () => {
    const expected = expectedAttacksMs(quarters, 60);
    const result = gradeTaps(expected, [10, 1150, 2010, 2500], 120);
    expect(result.attacks.map((a) => a.status)).toEqual(["ok", "near", "ok", "miss"]);
    expect(result.extraTaps).toEqual([2500]);
    expect(result.missed).toBe(1);
  });

  it("détecte la tendance à presser", () => {
    const result = gradeTaps([0, 500, 1000, 1500], [-60, 440, 945, 1440], 120);
    expect(result.tendency).toBe("rushing");
  });

  it("compense la latence mesurée", () => {
    expect(compensateLatency([100, 200], 80)).toEqual([20, 120]);
  });

  it("attribue les étoiles aux seuils 70, 85 et 95 %", () => {
    expect([0.69, 0.7, 0.85, 0.95].map(clapbackStars)).toEqual([0, 1, 2, 3]);
  });

  it("note la coordination et repère les mains inversées", () => {
    const left = [0, 1000];
    const right = [0, 500, 1000, 1500];
    const ok = gradeTwoHands(left, right, [5, 1010], [0, 500, 1000, 1500], 90);
    expect(ok.coordination).toBe(1);
    expect(ok.handsSwapped).toBe(false);
    const swapped = gradeTwoHands(left, right, [0, 500, 1000, 1500], [5, 1010], 90);
    expect(swapped.handsSwapped).toBe(true);
  });
});

describe("lecture de notes", () => {
  it("ne répète jamais deux fois la même note de suite", () => {
    const rng = createRng(42);
    const level = namingLevel("treble-1");
    for (let i = 0; i < 50; i++) {
      const notes = generateNamingQuestion(rng, level);
      for (let j = 1; j < notes.length; j++) expect(sameNote(notes[j]!, notes[j - 1]!)).toBe(false);
      for (const n of notes) {
        expect(diatonicIndex(n)).toBeGreaterThanOrEqual(diatonicIndex(level.low));
        expect(diatonicIndex(n)).toBeLessThanOrEqual(diatonicIndex(level.high));
      }
    }
  });

  it("corrige note par note sans tenir compte de l'octave", () => {
    const expected = [parseNote("F3"), parseNote("C4"), parseNote("A3"), parseNote("D3")];
    expect(gradeNaming(expected, [3, 0, 6, 1])).toEqual([true, true, false, true]);
  });
});

describe("dictée mélodique", () => {
  it("génère une mélodie conjointe qui commence sur Do", () => {
    const level = dictationLevel("d1");
    const melody = generateMelody(createRng(7), level);
    expect(melody).toHaveLength(3);
    expect(sameNote(melody[0]!, parseNote("C4"))).toBe(true);
    for (let i = 1; i < melody.length; i++) {
      expect(Math.abs(diatonicIndex(melody[i]!) - diatonicIndex(melody[i - 1]!))).toBe(1);
    }
  });

  it("donne 1 point, 0,5 à l'octave près et ne note pas la 1re note", () => {
    const expected = ["C4", "E4", "G4", "C5"].map(parseNote);
    const result = gradeDictation(expected, [null, parseNote("E4"), parseNote("G5"), parseNote("B4")]);
    expect(result.marks).toEqual(["given", "correct", "octave", "wrong"]);
    expect(result.score).toBe(1.5);
    expect(result.max).toBe(3);
  });
});

describe("quiz d'étape", () => {
  it("demande 7/10, soit 3,5 étoiles", () => {
    expect(quizPassed(7)).toBe(true);
    expect(quizPassed(6)).toBe(false);
    expect(quizStars(7, 10)).toBe(3.5);
    expect(quizStars(8, 10)).toBe(4);
  });

  it("tire 10 questions et complète avec le générateur", () => {
    const written: QuizQuestion[] = Array.from({ length: 4 }, (_, i) => ({
      id: `q${i}`,
      prompt: "?",
      choices: [{ id: "a" }, { id: "b" }],
      answerId: "a",
      topic: "la ronde",
    }));
    const quiz = buildStepQuiz(
      createRng(1),
      { questions: written, generators: [{ kind: "staff-naming", clef: "treble", low: "C4", high: "G4" }] },
      "latin",
    );
    expect(quiz).toHaveLength(10);
    expect(new Set(quiz.map((q) => q.id)).size).toBe(10);
  });

  it("résume les notions à revoir", () => {
    const quiz = ["la ronde", "la noire", "la ronde"].map<QuizQuestion>((topic, i) => ({
      id: String(i),
      prompt: "?",
      choices: [],
      answerId: "a",
      topic,
    }));
    expect(topicsToReview(quiz, ["b", "a", "b"])).toEqual(["la ronde (questions 1 et 3)"]);
  });
});

describe("synchronisation d'horloge", () => {
  it("garde l'échantillon au plus court aller-retour", () => {
    const estimate = estimateClockOffset([
      { t0: 0, serverTime: 1300, t1: 400 },
      { t0: 1000, serverTime: 2050, t1: 1100 },
    ]);
    expect(estimate.rttMs).toBe(100);
    expect(estimate.offsetMs).toBe(1000);
    expect(remainingMs(5000, 3000, 1000)).toBe(1000);
    expect(remainingMs(5000, 9000, 1000)).toBe(0);
  });
});
