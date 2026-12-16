import { CHORDS, INTERVALS } from "../music/intervals";
import { DEGREES, degreeName, type NamingSystem, midiNumber, note } from "../music/notes";
import { pick, randomInt, type Rng, shuffle } from "../music/random";

/**
 * Questions d'oreille : l'app joue des sons (en numéros MIDI), l'élève
 * choisit parmi des réponses. Les ateliers Intervalles, Accords et Notes à
 * l'oreille partagent ce format.
 */
export interface EarQuestion {
  readonly prompt: string;
  /** Groupes de notes joués l'un après l'autre ; un groupe = sons simultanés. */
  readonly sequence: readonly (readonly number[])[];
  readonly choices: readonly { readonly id: string; readonly label: string }[];
  readonly answerId: string;
  readonly feedback: string;
}

export type EarGame = "intervals" | "chords" | "notes";

const INTERVAL_SET = ["M3", "m3", "P4", "P5", "P8", "M2"];

export function generateEarQuestion(rng: Rng, game: EarGame, naming: NamingSystem): EarQuestion {
  switch (game) {
    case "intervals": {
      const pool = INTERVALS.filter((i) => INTERVAL_SET.includes(i.id));
      const target = pick(rng, pool);
      const others = shuffle(rng, pool.filter((i) => i.id !== target.id)).slice(0, 3);
      const root = randomInt(rng, 57, 67);
      return {
        prompt: "Quel intervalle entends-tu ?",
        sequence: [[root], [root + target.semitones]],
        choices: shuffle(rng, [target, ...others]).map((i) => ({ id: i.id, label: i.label })),
        answerId: target.id,
        feedback: `C'était une ${target.label.toLowerCase()}.`,
      };
    }
    case "chords": {
      const pool = CHORDS.slice(0, 2 + randomInt(rng, 0, 2));
      const target = pick(rng, pool);
      const root = randomInt(rng, 55, 64);
      const voiced = target.semitones.map((s) => root + s);
      return {
        prompt: "Cet accord est…",
        sequence: [...voiced.map((m) => [m]), voiced],
        choices: CHORDS.map((c) => ({ id: c.id, label: c.label })),
        answerId: target.id,
        feedback: `C'était un accord ${target.label.toLowerCase()}.`,
      };
    }
    case "notes": {
      const reference = note(0, 4);
      const target = note(pick(rng, DEGREES.slice(1)), 4);
      const others = shuffle(rng, DEGREES.slice(1).filter((d) => d !== target.degree)).slice(0, 3);
      const options = shuffle(rng, [target.degree, ...others]);
      return {
        prompt: `Voici le ${degreeName(0, naming)}, puis une autre note. Laquelle ?`,
        sequence: [[midiNumber(reference)], [midiNumber(target)]],
        choices: options.map((d) => ({ id: String(d), label: degreeName(d, naming) })),
        answerId: String(target.degree),
        feedback: `C'était le ${degreeName(target.degree, naming)}.`,
      };
    }
  }
}
