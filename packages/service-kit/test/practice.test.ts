import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FULL_PART, guessPart, partKey } from "@musikids/contracts/arrangements";
import { dailyKindOf, dailyPlan, dailyPoints, exercisePoints, streakOf } from "@musikids/contracts/practice";
import { buildZip, crc32, safeZipName } from "../src/zip";

describe("archive ZIP", () => {
  it("calcule le CRC-32 de référence", () => {
    expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  });

  it("produit une archive lisible, rangée par dossiers, noms nettoyés", () => {
    const zip = buildZip([
      { name: "Minuit/Arrangement complet/conducteur.pdf", data: Buffer.from("%PDF-1.4 test") },
      { name: "Minuit/Trompette/partie é.musicxml", data: Buffer.from("<score-partwise/>") },
      { name: "../../etc/passwd", data: Buffer.from("x") },
    ]);
    const dir = mkdtempSync(join(tmpdir(), "zip-"));
    const file = join(dir, "a.zip");
    writeFileSync(file, zip);
    const listing = execFileSync("python3", ["-c", "import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip()); print('\\n'.join(z.namelist())); print(z.read('Minuit/Trompette/partie é.musicxml').decode())", file]).toString();
    expect(listing).toContain("None");
    expect(listing).toContain("Minuit/Arrangement complet/conducteur.pdf");
    expect(listing).toContain("<score-partwise/>");
    expect(listing).toContain("\netc/passwd");
    expect(readFileSync(file).length).toBe(zip.length);
    expect(safeZipName("/a/../b:c")).toBe("a/b_c");
  });
});

describe("points et programme quotidien", () => {
  it("donne 4 exercices par jour selon l'instrument", () => {
    const piano = dailyPlan("piano", "2026-12-16");
    expect(piano).toHaveLength(4);
    expect(piano.map((i) => i.kind)).toEqual(["reading", "rhythm", "ear", "play"]);
    expect(new Set([dailyPlan("piano", "2026-12-16")[0]?.ref, dailyPlan("piano", "2026-12-17")[0]?.ref])).toEqual(new Set(["name-treble", "name-bass"]));
    expect(dailyPlan("violin", "2026-12-16")[0]?.ref).toBe("name-treble");
    expect(dailyPlan("percussion", "2026-12-16")[0]?.ref).toBe("rread");
    expect(dailyPlan("violin", "2026-12-16")[3]?.subtitle).toMatch(/^10 min · /);
    expect(dailyKindOf("intervals")).toBe("ear");
    expect(dailyKindOf("name-bass")).toBe("reading");
  });

  it("compte les points et la série de jours", () => {
    expect(exercisePoints(0.85)).toBe(9);
    expect(dailyPoints(0)).toBe(5);
    expect(dailyPoints(1)).toBe(10);
    expect(streakOf(["2026-12-14", "2026-12-15", "2026-12-16"], "2026-12-16")).toBe(3);
    expect(streakOf(["2026-12-14", "2026-12-15"], "2026-12-16")).toBe(2);
    expect(streakOf(["2026-12-13"], "2026-12-16")).toBe(0);
  });

  it("devine la partie d'après le nom du fichier", () => {
    expect(guessPart("02_Melodica2_Trompette.musicxml")).toBe("Melodica2 Trompette");
    expect(guessPart("Minuit - Conducteur.pdf")).toBe(FULL_PART);
    expect(partKey("Violon 1 (Élèves)")).toBe("violon-1-eleves");
  });
});
