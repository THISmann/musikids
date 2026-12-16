import { describe, expect, it } from "vitest";
import { parseMusicXml } from "./musicxml";
import { type Score, scoreTimeline, soundingEvents } from "./score";
import { layoutScore } from "./scoreLayout";
import { KEY_OPTIONS, keyInterval, transposePitch, transposeScore } from "./transpose";

const score = (notes: [string, number, number][], fifths = 0): Score => ({
  title: "t",
  tempo: 90,
  clef: "treble",
  measures: [
    {
      number: 1,
      quarters: notes.length,
      fifths,
      time: { beats: notes.length, beatType: 4 },
      entries: [],
      notes: notes.map(([step, alter, octave], i) => ({ at: i, quarters: 1, type: "quarter", dots: 0, pitch: { step: step as "C", alter, octave } })),
    },
  ],
});

describe("transposition", () => {
  it("nomme les tonalités", () => {
    expect(KEY_OPTIONS.find((k) => k.fifths === 0)?.major).toBe("Do majeur");
    expect(KEY_OPTIONS.find((k) => k.fifths === -3)?.major).toBe("Mi♭ majeur");
    expect(KEY_OPTIONS.find((k) => k.fifths === 1)?.minor).toBe("Mi mineur");
  });

  it("choisit l'intervalle le plus court entre deux toniques", () => {
    expect(keyInterval(0, 2)).toEqual({ steps: 1, semitones: 2 }); // Do → Ré
    expect(keyInterval(0, -1)).toEqual({ steps: 3, semitones: 5 }); // Do → Fa (quarte au-dessus, plus court)
    expect(keyInterval(0, 1)).toEqual({ steps: -3, semitones: -5 }); // Do → Sol (quarte en dessous)
    expect(keyInterval(0, 1, 1)).toEqual({ steps: 4, semitones: 7 }); // une octave plus haut
  });

  it("transpose Do majeur en Ré majeur avec la bonne orthographe", () => {
    const out = transposeScore(score([["C", 0, 4], ["E", 0, 4], ["F", 1, 4], ["B", 0, 4]]), 2);
    expect(out.measures[0]?.fifths).toBe(2);
    expect(out.measures[0]?.notes.map((n) => n.pitch)).toEqual([
      { step: "D", alter: 0, octave: 4 },
      { step: "F", alter: 1, octave: 4 },
      { step: "G", alter: 1, octave: 4 },
      { step: "C", alter: 1, octave: 5 },
    ]);
    // Fa♯ et Do♯ sont dans l'armure ; Sol♯ (venu de Fa♯) garde son dièse.
    expect(out.measures[0]?.notes.map((n) => n.accidental)).toEqual([undefined, undefined, "sharp", undefined]);
  });

  it("ajoute un bécarre quand la nouvelle armure l'exige", () => {
    const out = transposeScore(score([["F", 0, 4]]), 2); // Fa (Do maj.) → Sol en Ré maj.
    expect(out.measures[0]?.notes[0]?.pitch).toEqual({ step: "G", alter: 0, octave: 4 });
    const flat = transposeScore(score([["B", 0, 4]]), -1); // Si en Do → Mi en Fa maj. (quarte au-dessus)
    expect(flat.measures[0]?.notes[0]?.pitch).toEqual({ step: "E", alter: 0, octave: 5 });
    expect(transposePitch({ step: "B", alter: 0, octave: 4 }, 3, 5)).toEqual({ step: "E", alter: 0, octave: 5 });
  });

  it("garde la partition telle quelle sans changement", () => {
    const s = score([["C", 0, 4]]);
    expect(transposeScore(s, 0)).toBe(s);
  });
});

describe("rendu audio", () => {
  it("rend un WAV de la bonne durée, avec décompte", async () => {
    const { renderScore } = await import("../audio/renderScore");
    const { scoreTimeline } = await import("./score");
    const t = scoreTimeline(score([["C", 0, 4], ["E", 0, 4], ["G", 0, 4], ["C", 0, 5]]));
    const r = await renderScore(t, { bpm: 120, melody: true, click: true, countIn: true });
    expect(r.quarterSec).toBeCloseTo(0.5);
    expect(r.musicSec).toBeCloseTo(0.15 + 4 * 0.5);
    expect(r.blob.type).toBe("audio/wav");
    expect(r.blob.size).toBe(44 + 2 * Math.ceil(r.durationSec * 22_050));
  });
});

describe("partition de piano à deux portées", () => {
  const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<note><pitch><step>E</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><chord/><pitch><step>C</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<backup><duration>4</duration></backup>
<note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>5</voice><type>half</type><staff>2</staff></note>
<note><chord/><pitch><step>G</step><octave>3</octave></pitch><duration>4</duration><voice>5</voice><type>half</type><staff>2</staff></note>
</measure></part></score-partwise>`;

  it("lit la clé de fa, les accords, et fait sonner les deux mains", () => {
    const score = parseMusicXml(xml);
    expect(score.clef).toBe("treble");
    expect(score.lower?.clef).toBe("bass");
    expect(score.measures[0]?.notes.map((n) => n.chord?.length ?? 0)).toEqual([1, 0]);
    expect(score.lower?.measures[0]?.notes).toHaveLength(1);
    const events = soundingEvents(scoreTimeline(score));
    expect(events.map((e) => [e.start, e.midis])).toEqual([
      [0, [76, 72]],
      [0, [48, 55]],
      [1, [74]],
    ]);
  });

  it("aligne les deux portées et transpose la main gauche", () => {
    const score = parseMusicXml(xml);
    const system = layoutScore(score, 60).systems[0];
    expect(system?.lower?.notes[0]?.x).toBeCloseTo(system?.notes[0]?.x ?? -1);
    expect(system?.lower?.offset).toBeGreaterThanOrEqual(10);
    const up = transposeScore(score, 2);
    expect(up.lower?.measures[0]?.notes[0]?.pitch).toEqual({ step: "D", alter: 0, octave: 3 });
    expect(up.measures[0]?.notes[0]?.chord?.[0]).toEqual({ step: "D", alter: 0, octave: 5 });
  });
});
