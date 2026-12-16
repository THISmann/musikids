import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import type { ScoreDocument } from "@musikids/contracts/student/scores";
import { type ClapbackResult, clapbackStars, compensateLatency, expectedAttacksMs, gradeTaps, toleranceMs } from "@musikids/music-core/exercises/clapback";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { scoreTimeline } from "@musikids/music-core/notation/score";
import { type ScoreCursor, ScoreView } from "@musikids/music-core/react/ScoreView";
import { api, isApiError } from "../../../services/api";
import { audio } from "../../../services/audio/AudioEngine";
import { playEvents } from "../../../services/audio/scheduler";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button } from "../../../ui/components/Button";
import { Chip, Stars } from "../../../ui/components/controls";
import { type BeatClock, Metronome } from "../../../ui/components/Metronome";
import { clampBpm } from "../../../ui/components/metronomeRange";
import { TapPad } from "../../../ui/components/TapPad";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { ErrorState, LoadingState } from "../../shared/states";
import { CalibrationPrompt } from "../clapback/CalibrationPrompt";
import { TENDENCY_TEXT } from "../clapback/feedback";
import { startTime } from "../clapback/rhythmAudio";
import { useRhythmSettings } from "../clapback/useRhythmSettings";
import { useTapSession } from "../clapback/useTapSession";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";
import { noteAt, type Performance, performanceEvents, planPerformance, rhythmOf, unitName } from "./performance";

type Loaded = { id: string; score: ScoreDocument } | { id: string; error: "missing" | "network" };

/** Charge une partition puis ouvre l'exercice. */
export default function CanonScorePage() {
  const { scoreId = "" } = useParams();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const exit = useExit("/exercice/canon");

  useEffect(() => {
    let alive = true;
    const keep = (next: Loaded) => {
      if (alive) setLoaded(next);
    };
    api
      .getScore(scoreId)
      .then((score) => keep({ id: scoreId, score }))
      .catch((error: unknown) => keep({ id: scoreId, error: isApiError(error, "not_found") || isApiError(error, "validation") ? "missing" : "network" }));
    return () => {
      alive = false;
    };
  }, [scoreId, attempt]);

  const current = loaded?.id === scoreId ? loaded : null;
  if (current && "score" in current) return <CanonExercise key={scoreId} score={current.score} />;
  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit}>
          <span className="t-label">Canon</span>
        </ExerciseBar>
        {current ? (
          <ErrorState
            text={current.error === "missing" ? "Ce canon n'existe pas ou ne peut pas être lu." : "Impossible de charger ce canon."}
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

const VOICE_1 = "var(--teal-500)";
const MY_VOICE = "var(--star)";
const STATUS_COLOR = { ok: "var(--success)", near: "var(--amber-600)", miss: "var(--error)" } as const;

interface Run {
  voice: number | null;
  /** Écoute en canon (voix 1 à `voice` jouées par l'application). */
  listen: boolean;
  plan: Performance;
  musicMs: number;
  quarterMs: number;
}

/** Écouter la mélodie, puis frapper sa voix pendant que les autres jouent. */
function CanonExercise({ score }: { score: ScoreDocument }) {
  const exit = useExit("/exercice/canon");
  const timeline = useMemo(() => scoreTimeline(score), [score]);
  const { latencyMs, calibrated, tolerance } = useRhythmSettings();
  const session = useTapSession();
  const { tap } = session;
  const onTap = useCallback((t: number) => tap(t), [tap]);

  const voices = timeline.entries.filter((e) => e.voice > 1).map((e) => e.voice);
  const [voice, setVoice] = useState(voices[0] ?? 1);
  const [bpm, setBpm] = useState(() => clampBpm(score.tempo / timeline.pulse));
  const [click, setClick] = useState(true);
  const [skipCalibration, setSkipCalibration] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [clock, setClock] = useState<BeatClock | null>(null);
  const [result, setResult] = useState<ClapbackResult | null>(null);
  const [best, setBest] = useState(0);
  const [done, setDone] = useState(false);
  const silence = useRef<(() => void) | null>(null);
  useEffect(() => () => silence.current?.(), []);

  const time = score.measures[0]?.time ?? { beats: 4, beatType: 4 };
  const busy = session.phase !== "idle";

  /**
   * `mine` : voix frappée par l'élève, ou `null` pour écouter la voix 1 seule.
   * `listen` : l'application joue les voix 1 à `mine` en canon, sans frappe.
   */
  async function start(mine: number | null, listen = false) {
    await audio.unlock();
    silence.current?.();
    const quarterMs = 60000 / bpm / timeline.pulse;
    const plan = planPerformance(timeline, mine);
    const startMs = startTime(400);
    const musicMs = startMs + plan.leadQuarters * quarterMs;
    const endMs = musicMs + plan.endQuarters * quarterMs;
    silence.current = playEvents(performanceEvents(timeline, plan, mine, startMs, quarterMs, click));
    setResult(null);
    setRun({ voice: mine, plan, musicMs, quarterMs, listen });
    setClock({ startMs, beatMs: quarterMs * timeline.pulse, beats: timeline.beatsPerMeasure });

    if (mine === null || listen) {
      session.run("playing", musicMs, endMs + 200, () => setClock(null));
      return;
    }
    const rhythm = rhythmOf(timeline);
    const quarterBpm = 60000 / quarterMs;
    const tol = toleranceMs(tolerance, rhythm, quarterBpm);
    const length = timeline.quarters * quarterMs;
    session.run("tapping", musicMs + (plan.entryQuarters ?? 0) * quarterMs, endMs + tol * 2 + 250, (taps) => {
      const kept = compensateLatency(taps, latencyMs).filter((t) => t > -quarterMs / 2 && t < length + quarterMs / 2);
      const graded = gradeTaps(expectedAttacksMs(rhythm, quarterBpm), kept, tol);
      setResult(graded);
      setBest((b) => Math.max(b, graded.accuracy));
      setClock(null);
    });
  }

  function stop() {
    silence.current?.();
    session.cancel();
    setClock(null);
  }

  function finish() {
    recordActivity();
    const stars = seriesStars(best);
    void saveBest("canon", best, stars);
    void saveBest(`canon:${score.id}`, best, stars);
    setDone(true);
  }

  /** Notes frappées, colorées d'après la correction. */
  const colors = useMemo(() => {
    if (!result) return undefined;
    const attacks = timeline.notes.filter((n) => n.pitch && !n.tieStop);
    return new Map(attacks.map((n, i) => [n.index, STATUS_COLOR[result.attacks[i]?.status ?? "miss"]]));
  }, [result, timeline]);

  if (done) {
    return (
      <SeriesResult
        ratio={best}
        score={`${Math.round(best * 100)} %`}
        scoreLabel="de précision"
        message="Entrer au bon moment pendant que l'autre voix joue, c'est tout l'art du canon."
        onContinue={exit}
      />
    );
  }

  // Positions en noires depuis le début de la musique (négatives pendant le décompte).
  const position = busy && run ? (session.now - run.musicMs) / run.quarterMs : null;
  const entry = run?.plan.entryQuarters ?? null;
  const cursors: ScoreCursor[] = [];
  if (position !== null && position >= 0 && run && position < run.plan.endQuarters) {
    const first = run.voice === 1 ? null : noteAt(timeline, position % timeline.quarters);
    if (first !== null) cursors.push({ index: first, color: VOICE_1 });
    const mine = entry === null ? null : noteAt(timeline, position - entry);
    if (mine !== null) cursors.push({ index: mine, color: MY_VOICE });
  }
  const tapping = session.phase === "tapping";
  const pulsesLeft = position === null ? null : Math.ceil(((entry ?? 0) - position) / timeline.pulse - 1e-6);

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit}>
          <span className="t-label">{score.number ? `Canon n° ${score.number}` : "Canon"}</span>
        </ExerciseBar>
        <h1 className="t-h2 mt-8">{score.title}</h1>
        {score.composer && <p className="t-cap muted">{score.composer}</p>}

        <div className="card canon-score mt-12">
          <ScoreView score={score} cursors={cursors} colors={colors} maxHeight="46vh" label={`Portée de ${score.title}, ${time.beats}/${time.beatType}, ${score.measures.length} mesures`} />
        </div>

        <div className="canon-tools mt-12">
          <div className="card">
            <Metronome clock={clock} beats={timeline.beatsPerMeasure} bpm={bpm} unit={unitName(timeline.pulse)} disabled={busy} onBpm={setBpm} />
          </div>
          <div className="center canon-status" aria-live="polite">
            {!busy && !result && (
              <p className="t-body muted">{voices.length ? "Écoute d'abord la mélodie, puis frappe ta voix quand ton numéro arrive." : "Écoute la mélodie, puis frappe son rythme."}</p>
            )}
            {pulsesLeft !== null && pulsesLeft > 0 && pulsesLeft <= timeline.beatsPerMeasure && (
              <>
                <div className="t-cap muted">{tapping ? "Tu entres dans" : run?.listen && position !== null && position >= 0 ? `La voix ${String(run.voice)} entre dans` : "La musique commence dans"}</div>
                <div className="count-big">{pulsesLeft}</div>
              </>
            )}
            {pulsesLeft !== null && pulsesLeft > timeline.beatsPerMeasure && <div className="t-h2">{position !== null && position < 0 ? "Prépare-toi…" : "Écoute la voix 1…"}</div>}
            {pulsesLeft !== null && pulsesLeft <= 0 && <div className="t-h2 teal">{tapping ? "À toi !" : "Suis la portée"}</div>}
            {result && !busy && (
              <div className="col gap-4" style={{ alignItems: "center" }}>
                <Stars value={clapbackStars(result.accuracy)} max={3} size={22} />
                <div className="t-label">
                  {Math.round(result.accuracy * 100)} % · {TENDENCY_TEXT[result.tendency]}
                </div>
                <div className="t-cap muted">Vert : juste · orange : presque · rouge : à revoir</div>
              </div>
            )}
          </div>
        </div>

        {!busy && (
          <div className="chips mt-12" role="group" aria-label="Réglages">
            {voices.map((v) => (
              <Chip key={v} selected={voice === v} onToggle={() => setVoice(v)}>
                Voix {v}
              </Chip>
            ))}
            <Chip selected={click} onToggle={() => setClick((c) => !c)}>
              Son du métronome
            </Chip>
          </div>
        )}
        {!calibrated && !skipCalibration && !busy && <CalibrationPrompt onSkip={() => setSkipCalibration(true)} />}
        {tapping && (
          <div className="mt-12">
            <TapPad onTap={onTap} tone="teal" label="Tambour : frappe ta voix" keyCode="Space" caption="Touche le tambour ou appuie sur Espace" />
          </div>
        )}

        <div className="actions stretch">
          {busy ? (
            <Button block variant="soft" icon="close" onClick={stop}>
              Arrêter
            </Button>
          ) : (
            <>
              <div className="row gap-12">
                <Button variant="soft" className="grow" icon="headphones" onClick={() => void start(null)}>
                  {voices.length ? "Écouter la voix 1" : "Écouter"}
                </Button>
                {voices.length > 0 && (
                  <Button variant="soft" className="grow" icon="headphones" onClick={() => void start(voice, true)}>
                    {voice === 2 ? "Écouter 1 et 2" : `Écouter 1 à ${String(voice)}`}
                  </Button>
                )}
              </div>
              <Button block icon="play" onClick={() => void start(voice)}>
                {result ? "Recommencer" : voices.length ? `Jouer la voix ${String(voice)}` : "Jouer"}
              </Button>
              {result && (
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
