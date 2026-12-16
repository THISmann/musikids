import { csvCell, toCsv } from "./format";

describe("export CSV", () => {
  it("neutralise les formules (injection CSV)", () => {
    for (const evil of ["=HYPERLINK(\"http://x\")", "+1+1", "-2", "@SUM(A1)", "\tcmd", "\rcmd"]) {
      expect(csvCell(evil).startsWith(`"'`)).toBe(true);
    }
  });

  it("double les guillemets et encadre chaque cellule", () => {
    expect(csvCell('Léa "la star"')).toBe('"Léa ""la star"""');
    expect(csvCell(12)).toBe('"12"');
  });

  it("sépare par des points-virgules et des fins de ligne CRLF", () => {
    expect(toCsv([["Élève", "Score"], ["Léa", 92]])).toBe('"Élève";"Score"\r\n"Léa";"92"');
  });
});
