import { describe, expect, it } from "vitest";
import { musicXmlParts, parseMusicXml } from "./musicxml";
import { pulseQuarters, scoreTimeline, voiceCount } from "./score";
import { layoutScore } from "./scoreLayout";
import { parseXml, textAt } from "./xml";

const wrap = (measures: string, head = "") => `<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "x.dtd"><score-partwise>${head}<part id="P1">${measures}</part></score-partwise>`;
const attributes = (beats: number, type: number, fifths = 0) => `<attributes><divisions>2</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>${type}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`;
const note = (step: string, octave: number, duration: number, type: string, extra = "") => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration><voice>1</voice><type>${type}</type>${extra}</note>`;
const mark = (voice: number) => `<direction><direction-type><rehearsal>${voice}</rehearsal></direction-type></direction>`;

describe("lecture XML", () => {
  it("lit attributs, entités, CDATA et commentaires", () => {
    const root = parseXml('<a x="1 &gt; 0"><!-- > --><b>&#233;t&#xE9; &amp; fin</b><c><![CDATA[<d>]]></c><e/></a>');
    expect(root.attributes.x).toBe("1 > 0");
    expect(textAt(root, "b")).toBe("été & fin");
    expect(textAt(root, "c")).toBe("<d>");
    expect(root.children.map((c) => c.name)).toEqual(["b", "c", "e"]);
  });

  it("ne développe aucune entité déclarée dans la DTD", () => {
    const root = parseXml('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>');
    expect(textAt(root)).toBe("&x;");
  });

  it("refuse un fichier mal formé", () => {
    for (const bad of ["", "<a>", "<a></b>", "<a><b></a>", "texte", "<a/><b/>"]) expect(() => parseXml(bad)).toThrow();
    expect(() => parseXml("<a>".repeat(100) + "</a>".repeat(100))).toThrow(/imbriqué/);
  });
});

describe("lecture MusicXML", () => {
  const canon = wrap(
    `<measure number="0" implicit="yes">${attributes(3, 4, -1)}<direction><sound tempo="96"/></direction>${mark(1)}${note("A", 3, 1, "eighth")}${note("B", 3, 1, "eighth", "<accidental>natural</accidental>")}</measure>` +
      `<measure number="1">${note("D", 4, 3, "quarter", "<dot/><notations><fermata/></notations>")}${mark(2)}${note("E", 4, 1, "eighth")}<note><rest/><duration>2</duration><voice>1</voice><type>quarter</type></note></measure>` +
      `<measure number="2">${note("D", 4, 4, "half", '<tie type="start"/>')}</measure>`,
    "<work><work-number>7</work-number><work-title>Essai</work-title></work><identification><creator type='composer'>Moi</creator></identification>",
  );

  it("lit titre, armure, mesures, repères, points d'orgue et liaisons", () => {
    const score = parseMusicXml(canon);
    expect(score).toMatchObject({ title: "Essai", number: "7", composer: "Moi", tempo: 96, clef: "treble" });
    expect(score.measures[0]).toMatchObject({ fifths: -1, time: { beats: 3, beatType: 4 }, quarters: 1 });
    expect(score.measures[0]?.notes[1]?.accidental).toBe("natural");
    expect(score.measures[1]?.notes[0]).toMatchObject({ quarters: 1.5, dots: 1, fermata: true });
    expect(score.measures[1]?.notes[2]?.pitch).toBeNull();
    expect(score.measures[2]?.notes[0]?.tieStart).toBe(true);
    expect(voiceCount(score)).toBe(2);
  });

  it("place la levée sur le dernier temps et les entrées en temps absolu", () => {
    const t = scoreTimeline(parseMusicXml(canon));
    expect(t.pickup).toBe(1);
    expect(t.entries).toEqual([{ voice: 1, at: 0 }, { voice: 2, at: 2.5 }]);
    expect(t.pulses.slice(0, 3).map((p) => [p.at, p.beat])).toEqual([[0, 2], [1, 0], [2, 1]]);
    expect(t.quarters).toBe(6);
  });

  it("bat la noire pointée à 6/8 et la blanche à 3/2", () => {
    expect(pulseQuarters({ beats: 6, beatType: 8 })).toBe(1.5);
    expect(pulseQuarters({ beats: 3, beatType: 2 })).toBe(2);
    expect(pulseQuarters({ beats: 4, beatType: 4 })).toBe(1);
  });

  it("liste les parties d'un orchestre et lit celle demandée", () => {
    const head = '<part-list><score-part id="P1"><part-name>Violon 1</part-name></score-part><score-part id="P2"><part-name>Violoncelle</part-name></score-part></part-list>';
    const xml = `<?xml version="1.0"?><score-partwise>${head}<part id="P1"><measure number="1">${attributes(4, 4)}${note("E", 5, 8, "whole")}</measure></part><part id="P2"><measure number="1">${attributes(4, 4).replace("<sign>G</sign><line>2</line>", "<sign>F</sign><line>4</line>")}${note("C", 3, 8, "whole")}</measure></part></score-partwise>`;
    expect(musicXmlParts(xml)).toEqual([{ index: 0, name: "Violon 1" }, { index: 1, name: "Violoncelle" }]);
    expect(parseMusicXml(xml).measures[0]?.notes[0]?.pitch).toMatchObject({ step: "E", octave: 5 });
    const cello = parseMusicXml(xml, "x", 1);
    expect(cello.clef).toBe("bass");
    expect(cello.measures[0]?.notes[0]?.pitch).toMatchObject({ step: "C", octave: 3 });
    expect(() => parseMusicXml(xml, "x", 2)).toThrow(/partie/);
  });

  it("refuse une partition fausse ou vide, avec la mesure en cause", () => {
    expect(() => parseMusicXml("<html/>")).toThrow(/MusicXML/);
    expect(() => parseMusicXml(wrap(""))).toThrow(/aucune mesure/);
    expect(() => parseMusicXml(wrap(`<measure number="1">${attributes(2, 4)}${note("C", 4, 8, "whole")}</measure>`))).toThrow(/Mesure 1 : trop de temps/);
  });

  it("met en page sans perdre de note, quelle que soit la largeur", () => {
    const score = parseMusicXml(canon);
    for (const width of [20, 40, 100]) {
      const layout = layoutScore(score, width);
      expect(layout.systems.flatMap((s) => s.notes.map((n) => n.index))).toEqual([0, 1, 2, 3, 4, 5]);
      for (const s of layout.systems) {
        const xs = s.notes.map((n) => n.x);
        expect(xs).toEqual([...xs].sort((a, b) => a - b));
      }
    }
    // Les deux croches de la levée sont ligaturées.
    expect(layoutScore(score, 100).systems[0]?.beams).toHaveLength(1);
  });
});
