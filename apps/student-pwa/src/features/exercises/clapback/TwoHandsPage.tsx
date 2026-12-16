import { useCallback, useState } from "react";
import {
  compensateLatency,
  expectedAttacksMs,
  gradeTaps,
  gradeTwoHands,
  toleranceMs,
} from "@musikids/music-core/exercises/clapback";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { beatMs, POLYRHYTHM_3_2, totalBeats } from "@musikids/music-core/music/rhythm";
import { audio } from "../../../services/audio/AudioEngine";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button, IconButton } from "../../../ui/components/Button";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { TapPad } from "../../../ui/components/TapPad";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";
import { CalibrationPrompt } from "./CalibrationPrompt";
import { scheduleMetronome, scheduleRhythm, startTime } from "./rhythmAudio";
import { useRhythmSettings } from "./useRhythmSettings";
import { useTapSession } from "./useTapSession";

const BASE_TEMPO = 72;
const PASS = 0.7;

/** Progression en trois étapes, de la main seule à l'ensemble au vrai tempo. */
const STEPS = [
  { label: "Main gauche seule à 60 %", factor: 0.6, hands: "left" },
  { label: "Ensemble à 60 %", factor: 0.6, hands: "both" },
  { label: "Ensemble à 100 %", factor: 1, hands: "both" },
] as const;

interface Score {
  left: number;
  right: number | null;
  together: number | null;
  swapped: boolean;
}

/** 4.5 Clapback deux mains : polyrythmie 3 contre 2 (carte 14), en paysage. */
export default function TwoHandsPage() {
  const exit = useExit();
  const { latencyMs, calibrated, tolerance } = useRhythmSettings();
  const session = useTapSession();
  const { tap } = session;
  const tapLeft = useCallback((t: number) => tap(t, 0), [tap]);
  const tapRight = useCallback((t: number) => tap(t, 1), [tap]);
  const [skipCalibration, setSkipCalibration] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [score, setScore] = useState<Score | null>(null);
  const [finalRatio, setFinalRatio] = useState<number | null>(null);

  const step = STEPS[stepIndex] ?? STEPS[0];
  const tempo = BASE_TEMPO * step.factor;
  const beat = beatMs(tempo);
  const { left, right, meter } = POLYRHYTHM_3_2;
  const total = totalBeats(left);
  const countIn = meter.beats * 2;
  const expectedLeft = expectedAttacksMs(left, tempo);
  const expectedRight = expectedAttacksMs(right, tempo);
  const tol = toleranceMs(tolerance, right, tempo);
  const busy = session.phase !== "idle";

  async function listen() {
    await audio.unlock();
    const start = startTime();
    const first = start + countIn * beat;
    scheduleMetronome(start, countIn, beat, meter.beats);
    scheduleRhythm(first, left, beat, "low", -1);
    if (step.hands === "both") scheduleRhythm(first, right, beat, "high", 1);
    session.run("playing", first, first + total * beat + 150, () => undefined);
  }

  async function play() {
    await audio.unlock();
    const start = startTime();
    const first = start + countIn * beat;
    scheduleMetronome(start, countIn + total, beat, meter.beats);
    setScore(null);
    session.run("tapping", first, first + total * beat + tol * 2 + 250, (tapsLeft, tapsRight) => {
      const keep = (taps: number[]) => compensateLatency(taps, latencyMs).filter((t) => t > -beat / 2 && t < total * beat + beat / 2);
      if (step.hands === "left") {
        setScore({ left: gradeTaps(expectedLeft, keep(tapsLeft), tol).accuracy, right: null, together: null, swapped: false });
        return;
      }
      const graded = gradeTwoHands(expectedLeft, expectedRight, keep(tapsLeft), keep(tapsRight), tol);
      setScore({ left: graded.left.accuracy, right: graded.right.accuracy, together: graded.coordination, swapped: graded.handsSwapped });
    });
  }

  const overall = score ? (score.right === null ? score.left : (score.left + score.right + (score.together ?? 0)) / 3) : 0;
  const passed = score !== null && overall >= PASS;

  function next() {
    if (stepIndex + 1 >= STEPS.length) {
      recordActivity();
      void saveBest("clap2", overall, seriesStars(overall));
      setFinalRatio(overall);
      return;
    }
    setStepIndex(stepIndex + 1);
    setScore(null);
  }

  if (finalRatio !== null) {
    return (
      <SeriesResult
        ratio={finalRatio}
        score={`${Math.round(finalRatio * 100)} %`}
        scoreLabel="ensemble"
        message="Trois contre deux, aux deux mains : c'est un vrai défi de musicien !"
        onContinue={exit}
      />
    );
  }

  const elapsed = session.now - session.origin;
  const countdown = busy && elapsed < 0 ? Math.ceil(-elapsed / beat) : null;
  const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)} %`);

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content wide" style={{ paddingBottom: "calc(16px + var(--safe-bottom))" }}>
        <div className="topbar">
          <IconButton icon="close" label="Quitter l'exercice" onClick={exit} />
          <span className="grow" />
          <span className="chip soft">
            Étape {stepIndex + 1}/{STEPS.length} · {step.label}
          </span>
        </div>
        <p className="rotate-hint notice mt-8">
          <Icon name="replay" size="sm" />
          Tourne ton téléphone pour avoir plus de place.
        </p>
        {!calibrated && !skipCalibration && <CalibrationPrompt onSkip={() => setSkipCalibration(true)} />}

        <div className="two-hands mt-16">
          <div className="th-left">
            <TapPad onTap={tapLeft} tone="teal" core="G" caption="Main gauche (F)" label="Tambour main gauche" keyCode="KeyF" disabled={session.phase !== "tapping"} />
          </div>
          <div className="th-center col gap-12">
            <div className="card" style={{ padding: "12px 14px" }}>
              <div className="t-cap muted">
                {meter.beats}/{meter.unit} · 3 contre 2 · noire = {Math.round(tempo)}
              </div>
              <div className="row mt-8" style={{ gap: 10, color: "#C2704A", minHeight: 44, alignItems: "flex-end", opacity: step.hands === "left" ? 0.35 : 1 }}>
                <Illustration name="n-3" width={54} height={48} label="Triolet" />
                <Illustration name="n-3" width={54} height={48} label="Triolet" />
                <span className="t-cap" style={{ marginLeft: "auto" }}>
                  main droite
                </span>
              </div>
              <div style={{ height: 2, background: "var(--ink-300)", margin: "6px 0" }} />
              <div className="row" style={{ gap: 16, color: "var(--teal-700)", minHeight: 44, alignItems: "flex-start" }}>
                <Illustration name="n-8d" width={36} height={44} label="Deux noires" />
                <Illustration name="n-8d" width={36} height={44} label="Deux noires" />
                <span className="t-cap" style={{ marginLeft: "auto" }}>
                  main gauche
                </span>
              </div>
            </div>
            <div className="center" aria-live="polite" style={{ minHeight: 44 }}>
              {countdown !== null && <div className="count-big" style={{ fontSize: 40 }}>{countdown}</div>}
              {session.phase === "tapping" && countdown === null && <div className="t-h2 teal">Frappe !</div>}
              {session.phase === "playing" && countdown === null && <div className="t-h2">Écoute…</div>}
              {score && !busy && (
                <div className="col gap-8" style={{ alignItems: "center" }}>
                  <div className="row gap-8 wrap" style={{ justifyContent: "center" }}>
                    <span className="chip sm soft">Gauche {pct(score.left)}</span>
                    {score.right !== null && <span className="chip sm soft">Droite {pct(score.right)}</span>}
                    {score.together !== null && <span className="chip sm soft">Ensemble {pct(score.together)}</span>}
                  </div>
                  {score.swapped && <span className="t-cap" style={{ color: "var(--amber-700)" }}>Attention : tu as peut-être inversé les mains.</span>}
                  <span className="t-label">{passed ? "Réussi, tu peux passer à la suite !" : "Encore un essai : il faut 70 %."}</span>
                </div>
              )}
            </div>
            <div className="row gap-8">
              {score && !busy ? (
                <>
                  <Button variant="soft" className="grow" onClick={() => void play()}>
                    Réessayer
                  </Button>
                  <Button className="grow" disabled={!passed} onClick={next}>
                    {stepIndex + 1 >= STEPS.length ? "Mon bilan" : "Étape suivante"}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="soft" icon="play" className="grow" disabled={busy} onClick={() => void listen()}>
                    Écouter
                  </Button>
                  <Button className="grow" disabled={busy} onClick={() => void play()}>
                    À moi !
                  </Button>
                </>
              )}
            </div>
          </div>
          <div className="th-right">
            <TapPad onTap={tapRight} tone="peach" core="D" caption="Main droite (J)" label="Tambour main droite" keyCode="KeyJ" disabled={session.phase !== "tapping" || step.hands === "left"} />
          </div>
        </div>
        <p className="t-cap muted center mt-16">Hampes vers le haut : main droite, son aigu. Hampes vers le bas : main gauche, son grave.</p>
      </div>
    </main>
  );
}
