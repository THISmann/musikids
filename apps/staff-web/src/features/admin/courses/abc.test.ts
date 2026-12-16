import { abcEvents, parseAbc } from "./abc";

describe("parseAbc", () => {
  it("lit les en-têtes M: et L:, les notes, durées, silences et barres", () => {
    const score = parseAbc("X:1 M:3/4 L:1/4 K:C | C D2 z | c' B, ^F/2 |");
    expect(score.meter).toBe("3/4");
    expect(score.unknown).toBe(0);
    const notes = score.tokens.filter((t) => t.kind === "note");
    expect(notes.map((n) => n.midi)).toEqual([60, 62, 84, 59, 66]);
    expect(notes.map((n) => n.beats)).toEqual([1, 2, 1, 1, 0.5]);
    expect(score.tokens.filter((t) => t.kind === "bar")).toHaveLength(3);
    expect(abcEvents(score)).toContainEqual([null, 1]);
  });

  it("utilise la croche comme unité par défaut", () => {
    const [first] = parseAbc("C").tokens;
    expect(first).toMatchObject({ kind: "note", beats: 0.5 });
  });

  it("ignore et compte les signes inconnus, sans les interpréter", () => {
    const score = parseAbc("C @ ¤ § D");
    expect(score.unknown).toBeGreaterThan(0);
    expect(score.tokens.filter((t) => t.kind === "note")).toHaveLength(2);
  });

  it("borne la taille du texte analysé", () => {
    expect(parseAbc("C".repeat(10_000)).tokens).toHaveLength(2000);
  });
});
