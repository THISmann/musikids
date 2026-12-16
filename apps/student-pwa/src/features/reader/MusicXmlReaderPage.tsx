import { useEffect, useMemo, useRef, useState } from "react";
import { renderScore } from "@musikids/music-core/audio/renderScore";
import { MUSICXML_ACCEPT, readMusicXmlFile, type LocalScore } from "@musikids/music-core/notation/musicxmlFile";
import { scoreTimeline } from "@musikids/music-core/notation/score";
import { KEY_OPTIONS, scoreFifths, transposeScore } from "@musikids/music-core/notation/transpose";
import { ScoreView } from "@musikids/music-core/react/ScoreView";
import { audio } from "../../services/audio/AudioEngine";
import { Button } from "../../ui/components/Button";
import { Chip } from "../../ui/components/controls";
import { Metronome } from "../../ui/components/Metronome";
import { clampBpm } from "../../ui/components/metronomeRange";
import { noteAt, unitName } from "../exercises/canon/performance";
import { type Playback, playPassage } from "../orchestra/orchestraAudio";

const OCTAVES = [
  { value: -2, label: "2 octaves plus bas" },
  { value: -1, label: "1 octave plus bas" },
  { value: 0, label: "Même octave" },
  { value: 1, label: "1 octave plus haut" },
  { value: 2, label: "2 octaves plus haut" },
];

/** Position de lecture en noires, sur l'horloge audio. */
function usePosition(playback: Playback | null): number | null {
  const [position, setPosition] = useState<number | null>(null);
  useEffect(() => {
    if (!playback) return;
    let frame = 0;
    const draw = () => {
      setPosition((audio.nowMs() - playback.musicMs) / playback.quarterMs);
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [playback]);
  return playback ? position : null;
}

/**
 * Lecteur MusicXML : l'élève ouvre un fichier de son appareil (rien n'est
 * envoyé), le voit sur la portée, le transpose, l'écoute avec le métronome
 * et télécharge l'audio.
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
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header>
          <div className="t-cap muted">Atelier</div>
          <h1 className="t-h1">Lecteur MusicXML</h1>
        </header>
        <p className="t-body muted mt-8">Ouvre un fichier MusicXML (.musicxml) : tu le vois sur la portée, tu peux le transposer, l'écouter avec le métronome et télécharger l'audio. Le fichier reste sur ton appareil.</p>
        <input ref={input} type="file" hidden accept={MUSICXML_ACCEPT} aria-label="Fichier MusicXML" onChange={(e) => void open(e.target.files)} />
        <div className="row gap-8 mt-12">
          <Button icon="music" onClick={() => input.current?.click()}>
            {file ? "Ouvrir un autre fichier" : "Ouvrir un fichier MusicXML"}
          </Button>
        </div>
        {error && (
          <p className="t-cap mt-12" role="alert" style={{ color: "var(--error)" }}>
            {error}
          </p>
        )}
        {file && <Reader key={file.fileName} file={file} />}
      </div>
    </main>
  );
}

function Reader({ file }: { file: LocalScore }) {
  const [partIndex, setPartIndex] = useState(0);
  const part = file.parts[partIndex] ?? file.parts[0];
  const original = part ? scoreFifths(part.score) : 0;
  const [fifths, setFifths] = useState(original);
  const [octaves, setOctaves] = useState(0);
  const score = useMemo(() => (part ? transposeScore(part.score, fifths, octaves) : null), [part, fifths, octaves]);
  const timeline = useMemo(() => (score ? scoreTimeline(score) : null), [score]);
  const [bpm, setBpm] = useState(() => clampBpm((part?.score.tempo ?? 90) / (timeline?.pulse ?? 1)));
  const [click, setClick] = useState(true);
  const [melody, setMelody] = useState(true);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const position = usePosition(playback);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setPlayback(null);
  };
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => () => playback?.stop(), [playback]);

  if (!part || !score || !timeline) return null;

  async function listen() {
    if (!timeline) return;
    stop();
    await audio.unlock();
    const p = playPassage(timeline, bpm, { melody, click });
    setPlayback(p);
    timer.current = window.setTimeout(() => setPlayback(null), p.endMs - audio.nowMs() + 300);
  }

  async function download() {
    if (!timeline || !part) return;
    setRendering(true);
    setRenderError(null);
    try {
      const rendered = await renderScore(timeline, { bpm, melody, click, countIn: false });
      const key = KEY_OPTIONS.find((k) => k.fifths === fifths)?.major ?? "";
      const url = URL.createObjectURL(rendered.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${file.title} - ${part.name} - ${key}`.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 100) + ".wav";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setRenderError(e instanceof Error ? e.message : "Rendu audio impossible");
    } finally {
      setRendering(false);
    }
  }

  const index = playback && position !== null ? noteAt(timeline, position) : null;
  const countIn = playback && position !== null && position < 0 ? Math.ceil(-position / timeline.pulse - 1e-6) : null;
  const busy = playback !== null;

  return (
    <>
      <section className="card mt-16" aria-labelledby="reader-title">
        <h2 id="reader-title" className="t-h2">
          {file.title}
        </h2>
        <p className="t-cap muted">
          {part.name} · {score.measures.length} mesures
        </p>
        <div className="row gap-12 mt-12" style={{ flexWrap: "wrap" }}>
          {file.parts.length > 1 && (
            <label className="col gap-4">
              <span className="t-label">Partie</span>
              <select className="input" value={partIndex} disabled={busy} onChange={(e) => setPartIndex(Number(e.target.value))}>
                {file.parts.map((p, i) => (
                  <option key={p.index} value={i}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="col gap-4">
            <span className="t-label">Tonalité</span>
            <select className="input" aria-label="Transposer vers la tonalité" value={fifths} disabled={busy} onChange={(e) => setFifths(Number(e.target.value))}>
              {KEY_OPTIONS.map((k) => (
                <option key={k.fifths} value={k.fifths}>
                  {k.major} / {k.minor}
                  {k.fifths === original ? " (original)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="col gap-4">
            <span className="t-label">Octave</span>
            <select className="input" value={octaves} disabled={busy} onChange={(e) => setOctaves(Number(e.target.value))}>
              {OCTAVES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row gap-8 mt-12" style={{ flexWrap: "wrap" }}>
          {busy ? (
            <Button variant="soft" icon="close" onClick={stop}>
              Arrêter
            </Button>
          ) : (
            <Button icon="play" onClick={() => void listen()}>
              Écouter
            </Button>
          )}
          <Button variant="outline" icon="speaker" disabled={rendering} onClick={() => void download()}>
            {rendering ? "Préparation de l'audio…" : "Télécharger l'audio (WAV)"}
          </Button>
        </div>
        {renderError && (
          <p className="t-cap mt-8" role="alert" style={{ color: "var(--error)" }}>
            {renderError}
          </p>
        )}
        <div className="mt-12">
          <ScoreView score={score} cursors={index === null ? [] : [{ index, color: "var(--teal-500)" }]} maxHeight="48vh" label={`${file.title}, ${part.name}`} />
        </div>
      </section>

      <div className="canon-tools mt-12">
        <div className="card">
          <Metronome clock={playback?.clock ?? null} beats={timeline.beatsPerMeasure} bpm={bpm} unit={unitName(timeline.pulse)} disabled={busy} onBpm={setBpm} />
        </div>
        <div className="center canon-status" aria-live="polite">
          {countIn !== null && countIn > 0 ? (
            <>
              <div className="t-cap muted">La musique commence dans</div>
              <div className="count-big">{countIn}</div>
            </>
          ) : busy ? (
            <div className="t-h2 teal">Suis la portée</div>
          ) : (
            <div className="chips" role="group" aria-label="Réglages de l'écoute">
              <Chip selected={click} onToggle={() => setClick((c) => !c)}>
                Métronome
              </Chip>
              <Chip selected={melody} onToggle={() => setMelody((m) => !m)}>
                Mélodie
              </Chip>
            </div>
          )}
        </div>
      </div>
      <p className="t-cap muted mt-8">
        Le fichier audio suit la tonalité, le tempo et les réglages choisis.
      </p>
    </>
  );
}
