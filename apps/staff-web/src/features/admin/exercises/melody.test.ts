import { abcToMelody, frenchName, melodyToAbc, musicXmlToMelody, type MelodyNote } from "./melody";

const MELODY: MelodyNote[] = [
  { note: "G4", beats: 1 },
  { note: "A4", beats: 0.5 },
  { note: "B4", beats: 0.5 },
  { note: "C5", beats: 2 },
  { note: "E3", beats: 4 },
];

const xml = (notes: string) =>
  `<?xml version="1.0"?><score-partwise><part id="P1"><measure number="1">${notes}</measure></part></score-partwise>`;
const xmlNote = (step: string, octave: number, type: string, extra = "") => `<note>${extra}<pitch><step>${step}</step><octave>${String(octave)}</octave></pitch><type>${type}</type></note>`;

describe("mélodie de dictée", () => {
  it("fait l'aller-retour mélodie → ABC → mélodie", () => {
    const abc = melodyToAbc(MELODY);
    expect(abcToMelody(abc)).toEqual({ melody: MELODY });
  });

  it("refuse silences, altérations et durées hors palette", () => {
    expect(abcToMelody("L:1/4 C z D")).toEqual({ error: "Pas de silence dans une dictée" });
    expect(abcToMelody("L:1/4 C ^D")).toEqual({ error: "Altérations non prises en charge (Do majeur)" });
    expect(abcToMelody("L:1/4 C D3")).toEqual({ error: "Durées possibles : ronde, blanche, noire, croche" });
  });

  it("nomme les notes en français", () => {
    expect(frenchName("G2")).toBe("Sol2");
  });
});

describe("import MusicXML", () => {
  it("lit la première voix et ignore silences et accords", async () => {
    const file = new File(
      [xml(xmlNote("C", 4, "quarter") + "<note><rest/><type>quarter</type></note>" + xmlNote("E", 4, "half") + xmlNote("G", 4, "half", "<chord/>") + xmlNote("D", 4, "eighth"))],
      "dictee.musicxml",
    );
    expect(await musicXmlToMelody(file)).toEqual({
      melody: [
        { note: "C4", beats: 1 },
        { note: "E4", beats: 2 },
        { note: "D4", beats: 0.5 },
      ],
      truncated: false,
    });
  });

  it("refuse un mauvais type, un fichier illisible ou trop gros", async () => {
    expect(await musicXmlToMelody(new File(["x"], "dictee.mid"))).toHaveProperty("error");
    expect(await musicXmlToMelody(new File(["<score"], "dictee.xml"))).toEqual({ error: "Fichier MusicXML illisible" });
    expect(await musicXmlToMelody(new File(["a".repeat(500_001)], "dictee.xml"))).toEqual({ error: "Fichier trop volumineux (500 Ko au maximum)" });
  });
});
