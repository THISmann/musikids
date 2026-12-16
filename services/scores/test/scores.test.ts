import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScoreSchema, ScoreSummariesSchema } from "@musikids/contracts/student/scores";
import { scoreTimeline } from "@musikids/music-core/notation/score";
import { createScoresService, loadScoresConfig } from "../src/app";
import { scoreId, ScoreLibrary } from "../src/library";

const CANONS = fileURLToPath(new URL("../../../content/scores/canons", import.meta.url));
const xml = (title: string) =>
  `<score-partwise><work><work-title>${title}</work-title></work><part><measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>`;

describe("bibliothèque de partitions", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "scores-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("voit un fichier déposé, modifié puis retiré, sans redémarrage", async () => {
    const library = new ScoreLibrary(dir, { warn: vi.fn() });
    expect(await library.list()).toEqual([]);
    await writeFile(join(dir, "Été n° 2.musicxml"), xml("Un"));
    expect((await library.list()).map((s) => [s.id, s.title])).toEqual([["ete-n-2", "Un"]]);
    await writeFile(join(dir, "Été n° 2.musicxml"), xml("Deux !"));
    expect((await library.get("ete-n-2"))?.title).toBe("Deux !");
    await rm(join(dir, "Été n° 2.musicxml"));
    expect(await library.get("ete-n-2")).toBeNull();
  });

  it("signale une seule fois un fichier illisible et garde les autres", async () => {
    const warn = vi.fn();
    await writeFile(join(dir, "bon.xml"), xml("Bon"));
    await writeFile(join(dir, "casse.musicxml"), "<score-partwise><part>");
    await writeFile(join(dir, "notes.txt"), "rien");
    const library = new ScoreLibrary(dir, { warn });
    expect(await library.list()).toHaveLength(1);
    await library.list();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("produit des identifiants sûrs", () => {
    expect(scoreId("../../etc/passwd.xml")).toBe("passwd");
    expect(scoreId("Canon 007.musicxml")).toBe("canon-007");
  });
});

describe("canons livrés", () => {
  it("se lisent tous, avec des mesures justes et toutes les entrées", async () => {
    const warn = vi.fn();
    const library = new ScoreLibrary(CANONS, { warn });
    const list = ScoreSummariesSchema.parse(await library.list());
    expect(warn).not.toHaveBeenCalled();
    // Les 140 canons du recueil de l'école, plus ceux déposés ensuite.
    expect(list.map((s) => Number(s.number))).toEqual(expect.arrayContaining(Array.from({ length: 140 }, (_, i) => i + 1)));
    expect(list).toHaveLength((await readdir(CANONS)).filter((f) => f.endsWith(".musicxml")).length);
    for (const summary of list) {
      const score = ScoreSchema.parse(await library.get(summary.id));
      const t = scoreTimeline(score);
      let full = 0;
      expect(summary.voices, summary.title).toBeGreaterThanOrEqual(2);
      expect(t.entries.map((e) => e.voice), summary.title).toEqual(Array.from({ length: summary.voices }, (_, i) => i + 1));
      score.measures.forEach((m, i) => {
        if (m.time) full = (m.time.beats * 4) / m.time.beatType;
        if (i > 0 && i < score.measures.length - 1) expect(m.quarters, `${summary.title}, mesure ${m.number}`).toBe(full);
      });
    }
  });
});

describe("routes", () => {
  it("exige un jeton d'élève et annonce sa disponibilité", async () => {
    const { publicKey } = generateKeyPairSync("ed25519");
    const env = { PORT: "1", LOG_LEVEL: "silent", INTERNAL_TOKEN: "x".repeat(32), JWT_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }).toString(), SCORES_DIR: CANONS };
    const { app, close } = await createScoresService(loadScoresConfig(env));
    expect((await app.inject("/v1/scores")).statusCode).toBe(401);
    expect((await app.inject("/v1/scores/canon-071")).statusCode).toBe(401);
    expect((await app.inject("/ready")).statusCode).toBe(200);
    await close();
    const missing = await createScoresService(loadScoresConfig({ ...env, SCORES_DIR: join(CANONS, "absent") }));
    expect((await missing.app.inject("/ready")).statusCode).toBe(503);
    await missing.close();
  });
});
