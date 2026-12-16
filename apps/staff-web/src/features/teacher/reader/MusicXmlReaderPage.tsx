import { useMemo, useRef, useState } from "react";
import { noteAt } from "@musikids/music-core/audio/renderScore";
import { MUSICXML_ACCEPT, readMusicXmlFile, type LocalScore } from "@musikids/music-core/notation/musicxmlFile";
import { scoreTimeline } from "@musikids/music-core/notation/score";
import { KEY_OPTIONS, scoreFifths, transposeScore } from "@musikids/music-core/notation/transpose";
import { ScoreView } from "@musikids/music-core/react/ScoreView";
import { useRenderedPlayback } from "@musikids/music-core/react/useRenderedPlayback";
import { Checkbox, SelectField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Card, Empty, Note } from "../../../ui/components/primitives";
import { Page } from "../../../ui/layout/StaffShell";

const OCTAVES = [-2, -1, 0, 1, 2].map((o) => ({ value: String(o), label: o === 0 ? "Même octave" : `${String(Math.abs(o))} octave${Math.abs(o) > 1 ? "s" : ""} plus ${o > 0 ? "haut" : "bas"}` }));
const UNITS: Record<string, string> = { "1": "noire", "1.5": "noire pointée", "2": "blanche", "0.5": "croche", "3": "blanche pointée" };

/**
 * Lecteur MusicXML : un fichier de l'ordinateur (lu dans le navigateur,
 * jamais envoyé), affiché sur la portée, transposable, écoutable avec le
 * métronome et téléchargeable en WAV.
 */
export default function MusicXmlReaderPage() {
  const [file, setFile] = useState<LocalScore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function open(list: FileList | null) {
    const chosen = list?.[0];
    if (!chosen) return;
    setError(null);
    try {
      setFile(await readMusicXmlFile(chosen));
    } catch (e) {
      setFile(null);
      setError(e instanceof Error ? e.message : "Fichier illisible");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <Page title="Lecteur MusicXML" crumb="Ouvrir, transposer, écouter, télécharger">
      <Card title="Ouvrir un fichier" subtitle="Fichier MusicXML non compressé (.musicxml ou .xml). Il est lu dans le navigateur et n'est envoyé nulle part.">
        <input ref={input} type="file" hidden accept={MUSICXML_ACCEPT} aria-label="Fichier MusicXML" onChange={(e) => void open(e.target.files)} />
        <div className="row gap-8 mt-12">
          <button type="button" className="wbtn pri" onClick={() => input.current?.click()}>
            <Icon name="upload" size={16} /> {file ? "Ouvrir un autre fichier" : "Choisir un fichier"}
          </button>
        </div>
        {error && <Note tone="pink">{error}</Note>}
      </Card>
      {file ? (
        <Reader key={file.fileName} file={file} />
      ) : (
        <Empty icon="music" title="Aucun fichier ouvert">
          Choisissez un fichier MusicXML pour l'afficher sur la portée.
        </Empty>
      )}
    </Page>
  );
}

function Reader({ file }: { file: LocalScore }) {
  const [partIndex, setPartIndex] = useState("0");
  const part = file.parts[Number(partIndex)] ?? file.parts[0];
  const original = part ? scoreFifths(part.score) : 0;
  const [fifths, setFifths] = useState(String(original));
  const [octaves, setOctaves] = useState("0");
  const score = useMemo(() => (part ? transposeScore(part.score, Number(fifths), Number(octaves)) : null), [part, fifths, octaves]);
  const timeline = useMemo(() => (score ? scoreTimeline(score) : null), [score]);
  const [bpm, setBpm] = useState(() => Math.round((part?.score.tempo ?? 90) / (timeline?.pulse ?? 1)));
  const [click, setClick] = useState(true);
  const [melody, setMelody] = useState(true);
  const [preparing, setPreparing] = useState(false);
  const player = useRenderedPlayback();

  if (!part || !score || !timeline) return null;
  const tempo = Math.max(30, Math.min(240, bpm || 30));
  const busy = player.state !== "idle";
  const index = player.position !== null && player.position >= 0 ? noteAt(timeline, player.position) : undefined;
  const countIn = player.position !== null && player.position < 0 ? Math.ceil(-player.position / timeline.pulse - 1e-6) : null;
  const keyName = KEY_OPTIONS.find((k) => k.fifths === Number(fifths))?.major ?? "";

  async function download() {
    if (!timeline || !part) return;
    setPreparing(true);
    try {
      await player.download(timeline, { bpm: tempo, melody, click, countIn: false }, `${file.title} - ${part.name} - ${keyName}`);
    } finally {
      setPreparing(false);
    }
  }

  return (
    <Card className="mt-16" title={file.title} subtitle={`${part.name} · ${String(score.measures.length)} mesures${file.parts.length > 1 ? ` · ${String(file.parts.length)} parties dans le fichier` : ""}`}>
      <div className="row gap-12 mt-12" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
        {file.parts.length > 1 && (
          <SelectField label="Partie" value={partIndex} onChange={setPartIndex} disabled={busy} options={file.parts.map((p, i) => ({ value: String(i), label: p.name }))} />
        )}
        <SelectField
          label="Transposer vers"
          value={fifths}
          onChange={setFifths}
          disabled={busy}
          options={KEY_OPTIONS.map((k) => ({ value: String(k.fifths), label: `${k.major} / ${k.minor}${k.fifths === original ? " (original)" : ""}` }))}
        />
        <SelectField label="Octave" value={octaves} onChange={setOctaves} disabled={busy} options={OCTAVES} />
        <label className="col gap-4">
          <span className="t-label">
            Tempo : {tempo} à la {UNITS[String(timeline.pulse)] ?? "pulsation"}
          </span>
          <input type="range" min={30} max={240} value={tempo} disabled={busy} aria-label="Tempo" onChange={(e) => setBpm(Number(e.target.value))} />
        </label>
      </div>
      <div className="row gap-16 mt-12" style={{ flexWrap: "wrap", alignItems: "center" }}>
        <Checkbox checked={click} onChange={setClick} disabled={busy}>
          Métronome
        </Checkbox>
        <Checkbox checked={melody} onChange={setMelody} disabled={busy}>
          Mélodie
        </Checkbox>
        {busy ? (
          <button type="button" className="wbtn sec" onClick={player.stop}>
            <Icon name="stop" size={16} /> {player.state === "rendering" ? "Préparation…" : "Arrêter"}
          </button>
        ) : (
          <button type="button" className="wbtn pri" onClick={() => void player.play(timeline, { bpm: tempo, melody, click, countIn: true })}>
            <Icon name="play" size={16} /> Écouter
          </button>
        )}
        <button type="button" className="wbtn sec" disabled={preparing} onClick={() => void download()}>
          <Icon name="download" size={16} /> {preparing ? "Préparation de l'audio…" : "Télécharger l'audio (WAV)"}
        </button>
        <span className="t-cap muted" aria-live="polite">
          {countIn !== null && countIn > 0 ? `Décompte : ${String(countIn)}` : player.state === "playing" ? "Lecture en cours" : ""}
        </span>
      </div>
      {player.error && <Note tone="pink">{player.error}</Note>}
      <div className="mt-16">
        <ScoreView score={score} cursors={index === undefined ? [] : [{ index, color: "var(--teal-500, #23837D)" }]} maxHeight="60vh" label={`${file.title}, ${part.name}`} />
      </div>
    </Card>
  );
}
