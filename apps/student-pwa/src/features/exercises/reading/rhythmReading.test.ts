import { describe, expect, it } from "vitest";
import { expectedAttacksMs } from "@musikids/music-core/exercises/clapback";
import { RHYTHM_TABLE, startBpm } from "@musikids/music-core/music/rhythmTable";
import { countInPulses, gradeLine, lineSounds, lineTolerance, noteStatuses } from "./rhythmReading";

describe("lecture rythmique", () => {
  it("note 100 % une frappe exacte sur chacune des lignes du tableau", () => {
    for (const card of RHYTHM_TABLE) {
      for (const line of card.lines) {
        const quarterMs = 60000 / startBpm(card) / line.pulse;
        const [right = [], left = []] = line.voices.map((v) => expectedAttacksMs(v, 60000 / quarterMs));
        const result = gradeLine(line, quarterMs, lineTolerance(line, "beginner", 60000 / quarterMs), right, left);
        expect(result.accuracy, line.id).toBe(1);
        expect(result.swapped, line.id).toBe(false);
        expect([...noteStatuses(line, result).values()].every((s) => s === "ok"), line.id).toBe(true);
      }
    }
  });

  it("marque les notes oubliées au bon endroit", () => {
    const line = RHYTHM_TABLE[1]?.lines[9]; // 2-10 : noire, soupir | noire, demi-soupir, croche
    if (!line) throw new Error("2-10");
    const result = gradeLine(line, 1000, 100, [0, 2000], []);
    expect([...noteStatuses(line, result)]).toEqual([["0:0", "ok"], ["0:2", "ok"], ["0:4", "miss"]]);
  });

  it("compte au moins trois temps et bat la noire pointée à 12/8", () => {
    const [two, twelve] = [RHYTHM_TABLE[1]?.lines[0], RHYTHM_TABLE[0]?.lines[5]];
    if (!two || !twelve) throw new Error("lignes");
    expect(countInPulses(two)).toBe(4);
    expect(countInPulses(twelve)).toBe(4);
    expect(lineSounds(twelve, 0, 400, false).map((e) => e.atMs)).toEqual([0, 600, 1200, 1800, 2400, 3000, 3600, 4200]);
  });
});
