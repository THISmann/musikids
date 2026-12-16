import { useCallback, useState } from "react";
import {
  type ClapbackResult,
  clapbackStars,
  compensateLatency,
  expectedAttacksMs,
  gradeTaps,
  toleranceMs,
} from "@musikids/music-core/exercises/clapback";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { beatMs, type RhythmEvent, totalBeats } from "@musikids/music-core/music/rhythm";
import { audio } from "../../../services/audio/AudioEngine";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button } from "../../../ui/components/Button";
import { Stars } from "../../../ui/components/controls";
import { Icon } from "../../../ui/components/Icon";
import { TapPad } from "../../../ui/components/TapPad";
import { Timeline } from "../../../ui/components/Timeline";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";
import { CalibrationPrompt } from "./CalibrationPrompt";
import { TENDENCY_TEXT } from "./feedback";
import { scheduleMetronome, scheduleVoice, startTime } from "./rhythmAudio";
import { RhythmNotation } from "./RhythmNotation";
import { useRhythmSettings } from "./useRhythmSettings";
import { useTapSession } from "./useTapSession";

const TEMPO = 80;
const METER = 4;
const n = (beats: number): RhythmEvent => ({ kind: "note", beats });
/** Canon d'entraînement : deux mesures, que la voix 1 joue deux fois. */
const CANON: readonly RhythmEvent[] = [n(1), n(1), n(2), n(0.5), n(0.5), n(0.5), n(0.5), n(2)];

/** 4.4 Canon rythmique : l'app joue la voix 1, l'élève entre au repère 2. */
export default function CanonPage() {
  const exit = useExit();
  const { latencyMs, calibrated, tolerance } = useRhythmSettings();
  const session = useTapSession();
  const { tap } = session;
  const onTap = useCallback((t: number) => tap(t), [tap]);
  const [skipCalibration, setSkipCalibration] = useState(false);
  const [result, setResult] = useState<ClapbackResult | null>(null);
  const [best, setBest] = useState(0);
  const [done, setDone] = useState(false);

  const beat = beatMs(TEMPO);
  const length = totalBeats(CANON);
  const expected = expectedAttacksMs(CANON, TEMPO);
  const tol = toleranceMs(tolerance, CANON, TEMPO);
  const busy = session.phase !== "idle";

  async function start() {
    await audio.unlock();
    const t0 = startTime();
    const voice1 = t0 + METER * beat;
    const entry = voice1 + length * beat;
    scheduleMetronome(t0, METER, beat, METER);
    scheduleVoice(voice1, CANON, beat, 67);
    scheduleVoice(entry, CANON, beat, 67);
    setResult(null);
    session.run("tapping", entry, entry + length * beat + tol * 2 + 250, (taps) => {
      const kept = compensateLatency(taps, latencyMs).filter((t) => t > -beat / 2 && t < length * beat + beat / 2);
      const graded = gradeTaps(expected, kept, tol);
      setResult(graded);
      setBest((b) => Math.max(b, graded.accuracy));
    });
  }

  function finish() {
    recordActivity();
    void saveBest("canon", best, seriesStars(best));
    setDone(true);
  }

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

  const elapsed = session.now - session.origin;
  const beatsBeforeEntry = busy && elapsed < 0 ? Math.ceil(-elapsed / beat) : null;

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit}>
          <span className="t-label">Canon rythmique</span>
        </ExerciseBar>
        <div className="row gap-8 mt-8 wrap">
          <span className="chip">
            <Icon name="speaker" size="sm" style={{ color: "var(--teal-700)" }} />
            Voix 1 · piano
          </span>
          <span className="chip on">Ta voix : 2</span>
        </div>
        {!calibrated && !skipCalibration && <CalibrationPrompt onSkip={() => setSkipCalibration(true)} />}
        <div className="card mt-16">
          <div className="row between t-cap muted">
            <span>4/4 · noire = {TEMPO}</span>
            <span>Tu entres au repère 2</span>
          </div>
          <div className="mt-12">
            <RhythmNotation events={CANON} meterBeats={METER} />
          </div>
          <div className="mt-16">
            <Timeline expected={expected} result={result} liveTaps={session.liveTaps[0].filter((t) => t > -beat / 2)} totalMs={length * beat} />
          </div>
        </div>

        <div className="center mt-16" aria-live="polite" style={{ minHeight: 96 }}>
          {beatsBeforeEntry !== null && beatsBeforeEntry <= METER && (
            <>
              <div className="t-cap muted">Tu entres dans</div>
              <div className="count-big">{beatsBeforeEntry}</div>
            </>
          )}
          {beatsBeforeEntry !== null && beatsBeforeEntry > METER && <div className="t-h2">Écoute la voix 1…</div>}
          {session.phase === "tapping" && beatsBeforeEntry === null && <div className="t-h2 teal">À toi !</div>}
          {result && !busy && (
            <div className="col gap-4" style={{ alignItems: "center" }}>
              <Stars value={clapbackStars(result.accuracy)} max={3} size={22} />
              <div className="t-label">
                {Math.round(result.accuracy * 100)} % · {TENDENCY_TEXT[result.tendency]}
              </div>
            </div>
          )}
        </div>

        <TapPad onTap={onTap} tone="teal" label="Tambour : frappe ta voix" disabled={session.phase !== "tapping"} keyCode="Space" caption="Touche le tambour ou appuie sur Espace" />

        <div className="actions stretch">
          {result && !busy ? (
            <div className="row gap-12">
              <Button variant="soft" className="grow" onClick={() => void start()}>
                Recommencer
              </Button>
              <Button className="grow" onClick={finish}>
                Terminer
              </Button>
            </div>
          ) : (
            <Button block icon="play" disabled={busy} onClick={() => void start()}>
              Lancer le canon
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
