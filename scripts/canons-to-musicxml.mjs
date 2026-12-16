#!/usr/bin/env node
/**
 * Convertit les canons saisis en texte (content/scores/canons.txt) en fichiers
 * MusicXML 4.0 (content/scores/canons/). Chaque mesure est vérifiée : une durée
 * fausse arrête la conversion avec le numéro du canon et de la mesure.
 *
 *   node scripts/canons-to-musicxml.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const DIVISIONS = 12; // divisible par 3 (triolets) et par 4 (doubles croches)
const root = new URL("../content/scores/", import.meta.url);
const TYPES = { 4: ["whole", 0], 3: ["half", 1], 2: ["half", 0], 1.5: ["quarter", 1], 1: ["quarter", 0], 0.75: ["eighth", 1], 0.5: ["eighth", 0], 0.25: ["16th", 0] };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const isNote = (token) => !/^(\[|\(|:$)/.test(token);
const quarters = (text) => (text === "1/3" ? 1 / 3 : Number(text));

/** Altération portée par l'armure pour une lettre donnée. */
function keyAlter(letter, fifths) {
  if (fifths > 0) return "FCGDAEB".slice(0, fifths).includes(letter) ? 1 : 0;
  return "BEADGCF".slice(0, -fifths).includes(letter) ? -1 : 0;
}

function convert(header, body) {
  const [number, title, composer, page, key, meter, tempo] = header.split(";").map((s) => s.trim());
  const fail = (message) => {
    throw new Error(`Canon n° ${number} : ${message}`);
  };
  const fifths = Number(key);
  const timeOf = (text) => `<time><beats>${text.split("/")[0]}</beats><beat-type>${text.split("/")[1]}</beat-type></time>`;
  const bars = body.split("|").map((b) => b.trim().split(/\s+/).filter(Boolean));
  let meterNow = meter;
  const fulls = bars.map((bar) => {
    meterNow = /^\((\d+\/\d+)\)$/.exec(bar[0])?.[1] ?? meterNow;
    const [beats, unit] = meterNow.split("/").map(Number);
    return (beats * 4) / unit;
  });
  const same = (a, b) => Math.abs(a - b) < 1e-6;
  const lengths = bars.map((bar) => bar.filter(isNote).reduce((sum, t) => sum + quarters(/:([\d./]+)/.exec(t)?.[1] ?? fail(`signe inconnu « ${t} »`)), 0));
  const pickup = !same(lengths[0], fulls[0]);
  lengths.forEach((len, i) => {
    const edge = i === 0 || i === bars.length - 1;
    if (len > fulls[i] + 1e-6 || (!edge && !same(len, fulls[i]))) fail(`mesure ${i + 1} : ${len} noires au lieu de ${fulls[i]}`);
  });
  if (!same(lengths.at(-1), fulls.at(-1)) && !same(lengths[0] + lengths.at(-1), fulls.at(-1))) fail(`la levée et la dernière mesure ne se complètent pas (${lengths[0]} + ${lengths.at(-1)})`);

  let tied = false;
  const measures = bars.map((bar, i) => {
    const shown = new Map();
    const out = [];
    if (i === 0) {
      out.push(`<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${fifths}</fifths></key>${timeOf(meter)}<clef><sign>G</sign><line>2</line></clef></attributes>`);
      out.push(`<direction placement="above"><direction-type><metronome print-object="no"><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${tempo}"/></direction>`);
    }
    let triplet = 0;
    for (const token of bar) {
      if (token === ":") continue;
      if (token.startsWith("(")) {
        out.push(`<attributes>${timeOf(token.slice(1, -1))}</attributes>`);
        continue;
      }
      const entry = /^\[(\d)(?:\+([\d.]+))?\]$/.exec(token);
      if (entry) {
        const offset = entry[2] ? `<offset>${Number(entry[2]) * DIVISIONS}</offset>` : "";
        out.push(`<direction placement="above"><direction-type><rehearsal enclosure="none">${entry[1]}</rehearsal></direction-type>${offset}</direction>`);
        continue;
      }
      const m = /^(?:(r)|([A-G])([#b]?)(\d)):([\d./]+)(\^?)(~?)$/.exec(token) ?? fail(`signe inconnu « ${token} »`);
      const [type, dots] = (m[5] === "1/3" ? ["eighth", 0] : TYPES[Number(m[5])]) ?? fail(`durée inconnue « ${token} »`);
      const value = `<duration>${Math.round(quarters(m[5]) * DIVISIONS)}</duration>`;
      const shape = `<voice>1</voice><type>${type}</type>${"<dot/>".repeat(dots)}`;
      if (m[1]) {
        out.push(`<note><rest/>${value}${shape}</note>`);
        continue;
      }
      const alter = m[3] === "#" ? 1 : m[3] === "b" ? -1 : 0;
      const pitch = `<pitch><step>${m[2]}</step>${alter ? `<alter>${alter}</alter>` : ""}<octave>${m[4]}</octave></pitch>`;
      const slot = m[2] + m[4];
      const accidental = (shown.get(slot) ?? keyAlter(m[2], fifths)) === alter ? "" : `<accidental>${{ 1: "sharp", 0: "natural", [-1]: "flat" }[alter]}</accidental>`;
      shown.set(slot, alter);
      const start = m[7] === "~";
      triplet = m[5] === "1/3" ? (triplet % 3) + 1 : 0;
      const tuplet = triplet === 1 ? '<tuplet type="start"/>' : triplet === 3 ? '<tuplet type="stop"/>' : "";
      const modification = triplet ? "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>" : "";
      const ties = `${tied ? '<tie type="stop"/>' : ""}${start ? '<tie type="start"/>' : ""}`;
      const marks = `${tied ? '<tied type="stop"/>' : ""}${start ? '<tied type="start"/>' : ""}${tuplet}${m[6] ? '<fermata type="upright"/>' : ""}`;
      out.push(`<note>${pitch}${value}${ties}${shape.replace(/((?:<dot\/>)*)$/, `$1${accidental}${modification}`)}${marks ? `<notations>${marks}</notations>` : ""}</note>`);
      tied = start;
    }
    if (bar.at(-1) === ":") out.push('<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>');
    if (i === bars.length - 1) out.push('<barline location="right"><bar-style>light-heavy</bar-style></barline>');
    const implicit = i === 0 && pickup;
    return `    <measure number="${pickup ? i : i + 1}"${implicit ? ' implicit="yes"' : ""}>\n      ${out.join("\n      ")}\n    </measure>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-number>${number}</work-number><work-title>${esc(title)}</work-title></work>
  <identification>
    ${composer === "-" ? "" : `<creator type="composer">${esc(composer)}</creator>`}
    <source>Каноны МХО МСЦ ЕХБ, n° ${number}, p. ${page}</source>
  </identification>
  <part-list><score-part id="P1"><part-name>Canon</part-name></score-part></part-list>
  <part id="P1">
${measures.join("\n")}
  </part>
</score-partwise>
`;
  const name = `canon-${number.padStart(3, "0")}.musicxml`;
  writeFileSync(new URL(`canons/${name}`, root), xml);
  return name;
}

mkdirSync(new URL("canons/", root), { recursive: true });
const blocks = readFileSync(new URL("canons.txt", root), "utf8")
  .replace(/\r/g, "")
  .split("\n")
  .filter((l) => !l.startsWith("#"))
  .join("\n")
  .split(/\n\s*\n/)
  .map((b) => b.trim())
  .filter(Boolean);
const files = blocks.map((b) => {
  const cut = b.indexOf("\n");
  return convert(b.slice(0, cut), b.slice(cut + 1).replace(/\n/g, " "));
});
console.log(`${files.length} fichiers MusicXML écrits dans ${fileURLToPath(new URL("canons/", root))}`);
