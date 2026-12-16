import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import type { StudentOrchestraPart, Take } from "@musikids/contracts/orchestra";
import { scoreTimeline, type ScoreTimeline } from "@musikids/music-core/notation/score";
import { type ScoreCursor, ScoreView } from "@musikids/music-core/react/ScoreView";
import { api, isApiError } from "../../services/api";
import { audio } from "../../services/audio/AudioEngine";
import { Recorder, recordingSupported } from "../../services/audio/recorder";
import { recordActivity } from "../../services/progress/activity";
import { Button } from "../../ui/components/Button";
import { Chip, ProgressBar } from "../../ui/components/controls";
import { Icon } from "../../ui/components/Icon";
import { type BeatClock, Metronome } from "../../ui/components/Metronome";
import { clampBpm } from "../../ui/components/metronomeRange";
import { ExerciseBar } from "../../ui/components/TopBar";
import { noteAt, unitName } from "../exercises/canon/performance";
import { ErrorState, LoadingState } from "../shared/states";
import { useExit } from "../exercises/useExit";
import { type PartLine, type Playback, partLines, playPassage } from "./orchestraAudio";

type Loaded = { part: StudentOrchestraPart } | { error: "missing" | "network" };

/** Charge la partie attribuée, puis ouvre l'écran de travail. */
export default function OrchestraPartPage() {
  const { scoreId = "" } = useParams();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const exit = useExit("/orchestre");

  useEffect(() => {
    let alive = true;
    api
      .getOrchestraPart(scoreId)
      .then((part) => alive && setLoaded({ part }))
      .catch((error: unknown) => alive && setLoaded({ error: isApiError(error, "not_found") ? "missing" : "network" }));
    return () => {
      alive = false;
    };
  }, [scoreId, attempt]);

  if (loaded && "part" in loaded) return <PartWorkspace key={scoreId} part={loaded.part} />;
  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit}>
          <span className="t-label">Orchestre</span>
        </ExerciseBar>
        {loaded ? (
          <ErrorState
            text={loaded.error === "missing" ? "Cette partition n'est pas (ou plus) attribuée à toi." : "Impossible de charger ta partie."}
            onRetry={() => {
              setLoaded(null);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <LoadingState />
        )}
      </div>
    </main>
  );
}

const CURSOR = "var(--teal-500)";
const REC_CURSOR = "var(--error)";

/** Ce qui joue en ce moment : toute la partie, ou une ligne (écoute ou enregistrement). */
interface Active {
  key: "all" | number;
  mode: "listen" | "record";
  timeline: ScoreTimeline;
  playback: Playback;
}

type LineStatus = { kind: "uploading" } | { kind: "error"; text: string } | null;

/** Position de lecture en noires (négative pendant le décompte), mise à jour à chaque image. */
function usePosition(active: Active | null): number | null {
  const [position, setPosition] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const draw = () => {
      setPosition((audio.nowMs() - active.playback.musicMs) / active.playback.quarterMs);
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [active]);
  return active ? position : null;
}

function PartWorkspace({ part }: { part: StudentOrchestraPart }) {
  const exit = useExit("/orchestre");
  const lines = useMemo(() => partLines(part.score), [part.score]);
  const full = useMemo(() => scoreTimeline(part.score), [part.score]);
  const lineTimelines = useMemo(() => lines.map((l) => scoreTimeline(l.score)), [lines]);

  const [takes, setTakes] = useState<Take[]>(part.takes);
  const [bpm, setBpm] = useState(() => clampBpm(part.score.tempo / full.pulse));
  const [click, setClick] = useState(true);
  const [guide, setGuide] = useState(false);
  const [active, setActive] = useState<Active | null>(null);
  const [status, setStatus] = useState<Record<number, LineStatus>>({});
  const [micError, setMicError] = useState<string | null>(null);
  const [playingTake, setPlayingTake] = useState<string | null>(null);

  const finishTimer = useRef<number | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const player = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);

  const clearTimer = () => {
    if (finishTimer.current !== null) window.clearTimeout(finishTimer.current);
    finishTimer.current = null;
  };
  const stopPlayer = useCallback(() => {
    if (!player.current) return;
    player.current.audio.pause();
    URL.revokeObjectURL(player.current.url);
    player.current = null;
    setPlayingTake(null);
  }, []);

  useEffect(
    () => () => {
      clearTimer();
      recorder.current?.release();
      stopPlayer();
    },
    [stopPlayer],
  );

  const position = usePosition(active);
  const busy = active !== null;

  function stop() {
    clearTimer();
    active?.playback.stop();
    recorder.current?.release();
    recorder.current = null;
    setActive(null);
  }

  async function listen(key: "all" | number) {
    stopPlayer();
    await audio.unlock();
    const timeline = key === "all" ? full : lineTimelines[key];
    if (!timeline) return;
    const playback = playPassage(timeline, bpm, { melody: true, click });
    setActive({ key, mode: "listen", timeline, playback });
    finishTimer.current = window.setTimeout(() => setActive(null), playback.endMs - audio.nowMs() + 300);
  }

  async function record(index: number) {
    const line = lines[index];
    const timeline = lineTimelines[index];
    if (!line || !timeline) return;
    stopPlayer();
    setMicError(null);
    setStatus((s) => ({ ...s, [line.number]: null }));
    await audio.unlock();
    const r = new Recorder();
    try {
      await r.start(() => undefined);
    } catch {
      r.release();
      setMicError("Le micro n'est pas accessible. Autorise-le dans les réglages de ton navigateur, puis réessaie.");
      return;
    }
    recorder.current = r;
    // Métronome toujours présent pendant l'enregistrement : il guide sans couvrir l'instrument (casque conseillé).
    const playback = playPassage(timeline, bpm, { melody: guide, click: true });
    setActive({ key: index, mode: "record", timeline, playback });
    finishTimer.current = window.setTimeout(() => void finishRecording(line), playback.endMs - audio.nowMs() + 400);
  }

  async function finishRecording(line: PartLine) {
    finishTimer.current = null;
    const r = recorder.current;
    recorder.current = null;
    setActive(null);
    if (!r) return;
    const result = await r.stop();
    setStatus((s) => ({ ...s, [line.number]: { kind: "uploading" } }));
    try {
      const take = await api.submitOrchestraTake(part.id, { fromMeasure: line.fromMeasure, toMeasure: line.toMeasure, durationMs: Math.max(200, result.durationMs) }, result.blob);
      setTakes((list) => [...list.filter((t) => !(t.fromMeasure === take.fromMeasure && t.toMeasure === take.toMeasure)), take].sort((a, b) => a.fromMeasure - b.fromMeasure));
      setStatus((s) => ({ ...s, [line.number]: null }));
      recordActivity();
    } catch {
      setStatus((s) => ({ ...s, [line.number]: { kind: "error", text: "L'enregistrement n'a pas pu être envoyé. Réessaie." } }));
    }
  }

  async function playTake(take: Take) {
    if (playingTake === take.id) {
      stopPlayer();
      return;
    }
    stopPlayer();
    try {
      const blob = await api.getOrchestraTakeAudio(part.id, take.id);
      const url = URL.createObjectURL(blob);
      const element = new Audio(url);
      player.current = { audio: element, url };
      setPlayingTake(take.id);
      element.addEventListener("ended", stopPlayer, { once: true });
      await element.play();
    } catch {
      stopPlayer();
    }
  }

  const takeOf = (line: PartLine) => takes.find((t) => t.fromMeasure === line.fromMeasure && t.toMeasure === line.toMeasure);
  const playable = lines.filter((l) => !l.rest);
  const recorded = playable.filter((l) => takeOf(l)).length;

  /** Curseur de la note jouée, sur la portée concernée. */
  function cursorsFor(key: "all" | number): ScoreCursor[] {
    if (!active || active.key !== key || position === null) return [];
    const index = noteAt(active.timeline, position);
    return index === null ? [] : [{ index, color: active.mode === "record" ? REC_CURSOR : CURSOR }];
  }
  const countIn = active && position !== null && position < 0 ? Math.ceil(-position / active.timeline.pulse - 1e-6) : null;
  const clock: BeatClock | null = active?.playback.clock ?? null;

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit}>
          <span className="t-label">Orchestre · {part.partName}</span>
        </ExerciseBar>
        <h1 className="t-h2 mt-8">{part.title}</h1>
        <p className="t-cap muted">
          {part.partName} · donnée par {part.teacher}
        </p>

        <section className="card mt-12" aria-labelledby="whole-title">
          <div className="row between gap-12">
            <h2 id="whole-title" className="t-label">
              Toute ma partie · {part.score.measures.length} mesures
            </h2>
            {active?.key === "all" ? (
              <Button variant="soft" icon="close" onClick={stop}>
                Arrêter
              </Button>
            ) : (
              <Button icon="play" disabled={busy} onClick={() => void listen("all")}>
                Suivre ma partie
              </Button>
            )}
          </div>
          <div className="mt-8">
            <ScoreView score={part.score} cursors={cursorsFor("all")} maxHeight="38vh" label={`Partie de ${part.partName}, ${String(part.score.measures.length)} mesures`} />
          </div>
        </section>

        <div className="canon-tools mt-12">
          <div className="card">
            <Metronome clock={clock} beats={full.beatsPerMeasure} bpm={bpm} unit={unitName(full.pulse)} disabled={busy} onBpm={setBpm} />
          </div>
          <div className="center canon-status" aria-live="polite">
            {countIn !== null && countIn > 0 ? (
              <>
                <div className="t-cap muted">{active?.mode === "record" ? "L'enregistrement commence dans" : "La musique commence dans"}</div>
                <div className="count-big">{countIn}</div>
              </>
            ) : active?.mode === "record" ? (
              <div className="t-h2" style={{ color: "var(--error)" }}>
                ● Joue ta ligne !
              </div>
            ) : active ? (
              <div className="t-h2 teal">Suis la portée</div>
            ) : (
              <>
                <div className="t-label">
                  {recorded} ligne{recorded > 1 ? "s" : ""} enregistrée{recorded > 1 ? "s" : ""} sur {playable.length}
                </div>
                <ProgressBar value={recorded / Math.max(1, playable.length)} wide className="teal mt-8" label="Lignes enregistrées" />
              </>
            )}
          </div>
        </div>

        {!busy && (
          <div className="chips mt-12" role="group" aria-label="Réglages">
            <Chip selected={click} onToggle={() => setClick((c) => !c)}>
              Métronome à l'écoute
            </Chip>
            <Chip selected={guide} onToggle={() => setGuide((g) => !g)}>
              Mélodie guide pendant l'enregistrement
            </Chip>
          </div>
        )}
        {!recordingSupported() && <p className="t-cap mt-12" role="alert">Ce navigateur ne permet pas d'enregistrer : tu peux écouter et suivre ta partie.</p>}
        {micError && (
          <p className="t-cap mt-12" role="alert" style={{ color: "var(--error)" }}>
            {micError}
          </p>
        )}

        <h2 className="t-h2 mt-24">Enregistrer ligne par ligne</h2>
        <p className="t-cap muted mt-4">Une mesure de décompte, puis joue la ligne en suivant le curseur. Avec un casque, le métronome ne s'entend pas dans l'enregistrement.</p>
        <ol style={{ listStyle: "none" }}>
          {lines.map((line, index) => {
            if (line.rest) {
              // Plusieurs lignes de pauses à la suite : un seul repère.
              if (lines[index - 1]?.rest) return null;
              let last = line;
              while (lines[last.number]?.rest) last = lines[last.number] ?? last;
              const count = last.toMeasure - line.fromMeasure + 1;
              return (
                <li key={line.number}>
                  <section className="card mt-12 row between gap-12" aria-label={`Mesures ${String(line.fromMeasure)} à ${String(last.toMeasure)} : pauses`} style={{ opacity: 0.8 }}>
                    <div>
                      <div className="t-label">
                        Mesures {line.fromMeasure} à {last.toMeasure}
                      </div>
                      <div className="t-cap muted">
                        {count} mesure{count > 1 ? "s" : ""} de pause : compte-les, rien à jouer
                      </div>
                    </div>
                    <span className="chip soft">Pause</span>
                  </section>
                </li>
              );
            }
            const take = takeOf(line);
            const lineStatus = status[line.number] ?? null;
            const here = active?.key === index;
            return (
              <li key={line.number}>
                <section className="card mt-12" aria-label={`Ligne ${String(line.number)}, mesures ${String(line.fromMeasure)} à ${String(line.toMeasure)}`}>
                  <div className="row between gap-12">
                    <div>
                      <div className="t-label">Ligne {line.number}</div>
                      <div className="t-cap muted">
                        Mesures {line.fromMeasure} à {line.toMeasure}
                      </div>
                    </div>
                    {lineStatus?.kind === "uploading" ? (
                      <span className="chip soft">Envoi…</span>
                    ) : take ? (
                      <span className="chip soft" style={{ color: "var(--success)" }}>
                        <Icon name="check" size="sm" /> Enregistrée · {Math.round(take.durationMs / 1000)} s
                      </span>
                    ) : (
                      <span className="chip soft">À enregistrer</span>
                    )}
                  </div>
                  <div className="mt-8">
                    <ScoreView score={line.score} cursors={cursorsFor(index)} label={`Ligne ${String(line.number)}`} />
                  </div>
                  {lineStatus?.kind === "error" && (
                    <p className="t-cap mt-8" role="alert" style={{ color: "var(--error)" }}>
                      {lineStatus.text}
                    </p>
                  )}
                  <div className="row gap-8 mt-8" style={{ flexWrap: "wrap" }}>
                    {here ? (
                      <Button variant="soft" icon="close" onClick={stop}>
                        {active.mode === "record" ? "Annuler l'enregistrement" : "Arrêter"}
                      </Button>
                    ) : (
                      <>
                        <Button variant="soft" icon="headphones" disabled={busy} onClick={() => void listen(index)}>
                          Écouter
                        </Button>
                        <Button icon="mic" disabled={busy || lineStatus?.kind === "uploading" || !recordingSupported()} onClick={() => void record(index)}>
                          {take ? "Refaire" : "Enregistrer"}
                        </Button>
                        {take && (
                          <Button variant="outline" icon={playingTake === take.id ? "close" : "play"} disabled={busy} onClick={() => void playTake(take)}>
                            {playingTake === take.id ? "Arrêter" : "Réécouter"}
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </section>
              </li>
            );
          })}
        </ol>
      </div>
    </main>
  );
}
