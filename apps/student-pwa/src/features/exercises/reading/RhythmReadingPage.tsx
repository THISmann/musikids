import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useParams, useSearchParams } from "react-router";
import { clapbackStars, compensateLatency } from "@musikids/music-core/exercises/clapback";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { RHYTHM_TABLE, startBpm, type TableCard } from "@musikids/music-core/music/rhythmTable";
import { RhythmStaff } from "@musikids/music-core/react/RhythmStaff";
import { audio } from "../../../services/audio/AudioEngine";
import { playEvents } from "../../../services/audio/scheduler";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button } from "../../../ui/components/Button";
import { Stars } from "../../../ui/components/controls";
import { type BeatClock, Metronome } from "../../../ui/components/Metronome";
import { TapPad } from "../../../ui/components/TapPad";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { unitName } from "../canon/performance";
import { CalibrationPrompt } from "../clapback/CalibrationPrompt";
import { TENDENCY_TEXT } from "../clapback/feedback";
import { startTime } from "../clapback/rhythmAudio";
import { useRhythmSettings } from "../clapback/useRhythmSettings";
import { useTapSession } from "../clapback/useTapSession";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";
import { countInPulses, gradeLine, lineBestId, type LineResult, lineSounds, lineTolerance, noteStatuses, pulsesPerMeasure } from "./rhythmReading";

const LIST = "/exercice/lecture-rythmique";
const STATUS_COLOR = { ok: "var(--success)", near: "var(--amber-600)", miss: "var(--error)" } as const;
const percent = (v: number) => `${Math.round(v * 100)} %`;

/** Une carte du tableau, ligne par ligne : lire à vue, frapper, puis écouter le modèle. */
export default function RhythmReadingPage() {
  const { card = "" } = useParams();
  const [params] = useSearchParams();
  const table = RHYTHM_TABLE.find((c) => String(c.card) === card);
  if (!table) return <Navigate to={LIST} replace />;
  const wanted = table.lines.findIndex((l) => String(l.number) === params.get("ligne"));
  return <CardReading key={table.card} table={table} first={Math.max(0, wanted)} />;
}

function CardReading({ table, first }: { table: TableCard; first: number }) {
  const exit = useExit(LIST);
  const { latencyMs, calibrated, tolerance } = useRhythmSettings();
  const session = useTapSession();
  const { tap } = session;
  const tapRight = useCallback((t: number) => tap(t, 0), [tap]);
  const tapLeft = useCallback((t: number) => tap(t, 1), [tap]);
  const [index, setIndex] = useState(first);
  const [bpm, setBpm] = useState(() => startBpm(table));
  const [skipCalibration, setSkipCalibration] = useState(false);
  const [clock, setClock] = useState<BeatClock | null>(null);
  const [result, setResult] = useState<LineResult | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [done, setDone] = useState(false);
  const silence = useRef<(() => void) | null>(null);
  useEffect(() => () => silence.current?.(), []);

  const line = table.lines[index];
  const colors = useMemo(() => {
    if (!line || !result) return undefined;
    return new Map([...noteStatuses(line, result)].map(([note, status]) => [note, STATUS_COLOR[status]]));
  }, [line, result]);
  if (!line) return null;

  const two = table.hands === 2;
  const busy = session.phase !== "idle";
  const tapping = session.phase === "tapping";
  const last = index + 1 >= table.lines.length;
  const quarterMs = 60000 / bpm / line.pulse;
  const played = Object.values(scores);
  const average = played.length ? played.reduce((s, v) => s + v, 0) / played.length : 0;

  async function start(model: boolean) {
    if (!line) return;
    await audio.unlock();
    silence.current?.();
    const startMs = startTime(400);
    const musicMs = startMs + countInPulses(line) * line.pulse * quarterMs;
    const endMs = musicMs + line.measure * line.measures * quarterMs;
    silence.current = playEvents(lineSounds(line, startMs, quarterMs, model));
    setResult(null);
    setClock({ startMs, beatMs: quarterMs * line.pulse, beats: pulsesPerMeasure(line) });
    if (model) {
      session.run("playing", musicMs, endMs + 200, () => setClock(null));
      return;
    }
    const tol = lineTolerance(line, tolerance, 60000 / quarterMs);
    session.run("tapping", musicMs, endMs + tol * 2 + 250, (right, left) => {
      const graded = gradeLine(line, quarterMs, tol, compensateLatency(right, latencyMs), compensateLatency(left, latencyMs));
      setClock(null);
      setResult(graded);
      setScores((s) => ({ ...s, [line.id]: Math.max(s[line.id] ?? 0, graded.accuracy) }));
      void saveBest(lineBestId(line.id), graded.accuracy, clapbackStars(graded.accuracy));
    });
  }

  function stop() {
    silence.current?.();
    session.cancel();
    setClock(null);
  }

  function open(next: number) {
    setIndex(next);
    setResult(null);
  }

  function finish() {
    recordActivity();
    void saveBest("rread", average, seriesStars(average));
    setDone(true);
  }

  if (done) {
    return (
      <SeriesResult
        ratio={average}
        score={percent(average)}
        scoreLabel="de précision"
        message={`Carte ${table.card} : ${played.length} ligne${played.length > 1 ? "s" : ""} de rythme lue${played.length > 1 ? "s" : ""}.`}
        onContinue={exit}
      />
    );
  }

  const position = busy ? (session.now - session.origin) / quarterMs : null;
  const pulsesLeft = position === null ? 0 : Math.ceil(-position / line.pulse - 1e-6);
  const meter = `${line.meter.beats}/${line.meter.unit}`;

  return (
    <main id="main" className={`exercise bg-soft reading${busy ? " reading-busy" : ""}`}>
      <div className="content">
        <ExerciseBar onClose={exit} value={index / table.lines.length} count={`${index + 1}/${table.lines.length}`} />
        <div className="reading-title row between gap-12 mt-8">
          <h1 className="t-h2">
            Carte {table.card} · {table.title}
          </h1>
          <select className="input reading-line" aria-label="Choisir une ligne" value={index} disabled={busy} onChange={(e) => open(Number(e.target.value))}>
            {table.lines.map((l, i) => (
              <option key={l.id} value={i}>
                Ligne {l.number}
                {scores[l.id] === undefined ? "" : ` · ${percent(scores[l.id] ?? 0)}`}
              </option>
            ))}
          </select>
        </div>

        <div className="card canon-score mt-12">
          <RhythmStaff
            key={line.id}
            line={line}
            colors={colors}
            position={session.phase === "playing" ? position : null}
            label={`Carte ${table.card}, ligne ${line.number}, mesure à ${meter}${two ? ", main droite en haut, main gauche en bas" : ""}`}
          />
        </div>

        <div className="canon-tools mt-12">
          <div className="card">
            <Metronome clock={clock} beats={pulsesPerMeasure(line)} bpm={bpm} unit={unitName(line.pulse)} disabled={busy} onBpm={setBpm} />
          </div>
          <div className="center canon-status" aria-live="polite">
            {!busy && !result && (
              <p className="t-body muted">
                {two ? "Notes du haut : main droite. Notes du bas : main gauche." : "Lis la ligne dans ta tête, puis appuie sur « À moi ! »."}
              </p>
            )}
            {busy && pulsesLeft > 0 && <div className="count-big">{pulsesLeft}</div>}
            {busy && pulsesLeft <= 0 && <div className={`t-h2${tapping ? " teal" : ""}`}>{tapping ? "Frappe !" : "Écoute…"}</div>}
            {result && !busy && (
              <div className="col gap-4" style={{ alignItems: "center" }}>
                <Stars value={clapbackStars(result.accuracy)} max={3} size={22} />
                <div className="t-label">
                  {percent(result.accuracy)}
                  {two ? ` · ensemble ${percent(result.together ?? 0)}` : ` · ${TENDENCY_TEXT[result.voices[0]?.tendency ?? "steady"]}`}
                </div>
                <div className="t-cap muted">{result.swapped ? "Attention : tu as peut-être inversé les mains." : "Vert : juste · orange : presque · rouge : à revoir"}</div>
              </div>
            )}
          </div>
        </div>

        {!calibrated && !skipCalibration && !busy && <CalibrationPrompt onSkip={() => setSkipCalibration(true)} />}
        {tapping &&
          (two ? (
            <div className="two-pads mt-12">
              <TapPad onTap={tapLeft} tone="teal" core="G" caption="Main gauche (F)" label="Tambour main gauche" keyCode="KeyF" />
              <TapPad onTap={tapRight} tone="peach" core="D" caption="Main droite (J)" label="Tambour main droite" keyCode="KeyJ" />
            </div>
          ) : (
            <div className="mt-12">
              <TapPad onTap={tapRight} tone="wood" label="Tambour : frappe le rythme" keyCode="Space" caption="Touche le tambour ou appuie sur Espace" />
            </div>
          ))}

        <div className="actions stretch">
          {busy ? (
            <Button block variant="soft" icon="close" onClick={stop}>
              Arrêter
            </Button>
          ) : (
            <>
              <div className="row gap-12">
                <Button variant="soft" className="grow" icon="headphones" onClick={() => void start(true)}>
                  Écouter
                </Button>
                <Button variant={result ? "soft" : "primary"} className="grow" onClick={() => void start(false)}>
                  {result ? "Réessayer" : "À moi !"}
                </Button>
              </div>
              {result && (
                <Button block onClick={() => (last ? finish() : open(index + 1))}>
                  {last ? "Mon bilan" : "Ligne suivante"}
                </Button>
              )}
              {!result && played.length > 0 && (
                <Button block variant="outline" onClick={finish}>
                  Terminer
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
