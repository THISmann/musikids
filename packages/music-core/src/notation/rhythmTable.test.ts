import { describe, expect, it } from "vitest";
import { attackBeats, totalBeats } from "../music/rhythm";
import { CLAPBACK_CARDS, DICTATION_LINES, findLine, mainVoice, RHYTHM_TABLE, startBpm } from "../music/rhythmTable";
import { layoutRhythm, minRhythmWidth } from "./rhythmLayout";

const line = (card: number, number: number) => {
  const found = RHYTHM_TABLE[card - 1]?.lines[number - 1];
  if (!found) throw new Error(`${card}-${number}`);
  return found;
};
const all = RHYTHM_TABLE.flatMap((c) => c.lines);

describe("tableau métrorythmique", () => {
  it("contient les 15 cartes et toutes leurs lignes", () => {
    expect(RHYTHM_TABLE.map((c) => c.card)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(RHYTHM_TABLE.map((c) => c.lines.length)).toEqual([10, 13, 14, 17, 16, 16, 16, 24, 21, 9, 15, 14, 7, 12, 15]);
    expect(RHYTHM_TABLE.filter((c) => c.hands === 2).map((c) => c.card)).toEqual([13, 14, 15]);
  });

  it("fournit le clapback et la dictée à partir des cartes 1 à 3", () => {
    expect(CLAPBACK_CARDS.map((c) => c.lines.map((l) => l.id))).toEqual([1, 2, 3].map((c) => [1, 2, 3, 4, 5].map((n) => `${c}-${n}`)));
    expect(DICTATION_LINES).toHaveLength(32);
    expect(findLine("2-1")).toBe(line(2, 1));
    for (const l of DICTATION_LINES) {
      const others = DICTATION_LINES.filter((o) => o.meter.beats === l.meter.beats && attackBeats(mainVoice(o)).join() !== attackBeats(mainVoice(l)).join());
      expect(others.length, l.id).toBeGreaterThanOrEqual(2);
    }
  });

  it("remplit exactement chaque mesure, à chaque voix", () => {
    for (const l of all) {
      for (const voice of l.voices) {
        expect(totalBeats(voice), l.id).toBeCloseTo(l.measure * l.measures);
        expect(voice[0]?.at).toBe(0);
      }
    }
  });

  it("donne les mêmes frappes aux deux écritures réunies par un crochet", () => {
    // Écriture avec liaisons, puis avec points. La paire 9-3/4 manque exprès : le
    // document n'imprime qu'une des deux liaisons de 9-3, et la saisie le suit.
    for (const [card, a, b] of [[4, 2, 3], [4, 4, 5], [4, 6, 7], [4, 9, 10], [4, 11, 12], [4, 16, 17], [5, 4, 5], [5, 9, 10], [5, 12, 13], [8, 1, 2], [8, 3, 4], [8, 5, 6], [8, 9, 10], [8, 11, 12], [9, 1, 2], [9, 5, 6], [9, 7, 8], [9, 9, 10]] as const) {
      expect(attackBeats(line(card, a).voices[0] ?? []), `${card}-${a}/${b}`).toEqual(attackBeats(line(card, b).voices[0] ?? []));
    }
  });

  it("ne frappe ni les silences ni les notes liées", () => {
    expect(attackBeats(line(8, 19).voices[0] ?? [])).toEqual([0, 0.75, 1.5, 1.75, 2.75, 3, 3.25, 3.75]);
    expect(attackBeats(line(4, 3).voices[0] ?? [])).toEqual([0]);
  });

  it("cale les divisions irrégulières sur le temps", () => {
    const attacks = attackBeats(line(10, 5).voices[0] ?? []);
    expect(attacks).toHaveLength(28);
    expect(attacks[7]).toBeCloseTo(1);
    expect(attackBeats(line(15, 13).voices[0] ?? [])[1]).toBeCloseTo(1.2);
  });

  it("propose un tempo plus lent quand les notes sont plus courtes", () => {
    expect(RHYTHM_TABLE.map(startBpm)).toEqual([40, 72, 72, 72, 72, 60, 60, 60, 60, 40, 40, 40, 40, 40, 72]);
  });
});

describe("gravure d'une ligne de rythme", () => {
  it("garde les notes de chaque ligne dans l'ordre, sans débordement", () => {
    for (const l of all) {
      for (const measures of new Set([1, l.measures])) {
        const width = minRhythmWidth(l, measures);
        const layout = layoutRhythm(l, width);
        expect(layout.width, l.id).toBeLessThanOrEqual(width + 0.31);
        expect(layout.systems.flatMap((s) => s.glyphs)).toHaveLength(l.voices.flat().length);
        for (const s of layout.systems) {
          l.voices.forEach((_, v) => {
            const xs = s.glyphs.filter((g) => g.voice === v).map((g) => g.x);
            xs.slice(1).forEach((x, i) => expect(x - (xs[i] ?? 0), l.id).toBeGreaterThan(1.5));
          });
        }
      }
    }
  });

  it("ligature par temps, avec une barre partielle pour croche pointée-double", () => {
    const system = layoutRhythm(line(8, 10), 60).systems[0];
    expect(system?.beams).toHaveLength(8);
    expect(system?.glyphs.every((g) => g.flags === 0)).toBe(true);
    // Double-croche pointée suivie d'une autre croche pointée (9-16), et 4 contre 3 (15-4).
    expect(layoutRhythm(line(9, 16), 80).systems[0]?.glyphs.slice(0, 7).map((g) => g.flags)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(layoutRhythm(line(15, 4), 80).systems[0]?.glyphs.filter((g) => g.voice === 0).every((g) => g.flags === 0)).toBe(true);
    // Croche-noire-croche : pas de ligature par-dessus la noire.
    expect(layoutRhythm(line(4, 12), 60).systems[0]?.beams).toHaveLength(0);
  });

  it("met un crochet aux triolets sans ligature complète et coupe les liaisons en fin de rang", () => {
    expect(layoutRhythm(line(11, 8), 60).systems[0]?.tuplets.map((t) => t.bracket)).toEqual([true, true, false, false]);
    const split = layoutRhythm(line(8, 17), minRhythmWidth(line(8, 17), 1));
    expect(split.systems.map((s) => s.ties.length)).toEqual([1, 1]);
  });
});
