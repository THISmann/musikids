import { useCallback, useState } from "react";
import { Navigate, useSearchParams } from "react-router";
import {
  type ClapbackResult,
  clapbackStars,
  compensateLatency,
  expectedAttacksMs,
  gradeTaps,
  toleranceMs,
} from "@musikids/music-core/exercises/clapback";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { beatMs, totalBeats } from "@musikids/music-core/music/rhythm";
import { CLAPBACK_CARDS, mainVoice, startBpm } from "@musikids/music-core/music/rhythmTable";
import { RhythmStaff } from "@musikids/music-core/react/RhythmStaff";
import { audio } from "../../../services/audio/AudioEngine";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { enqueueSubmission } from "../../../services/storage/outbox";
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
import { scheduleMetronome, scheduleRhythm, startTime } from "./rhythmAudio";
import { useRhythmSettings } from "./useRhythmSettings";
import { useTapSession } from "./useTapSession";

const HOMEWORK_ID = /^[a-z0-9-]{1,40}$/;

/**
 * 4.3 Clapback une main : écouter la ligne, puis la refrapper sur le
 * tambour. Avec `mode=sight`, lecture rythmique à vue (sans modèle) : hors
 * devoir, elle se fait sur les 15 cartes du tableau.
 * Avec `homework=…`, le bilan est rendu au professeur.
 */
export default function ClapbackPage() {
  const [params] = useSearchParams();
  const cardNumber = Math.min(3, Math.max(1, Number.parseInt(params.get("card") ?? "1", 10) || 1));
  const sight = params.get("mode") === "sight";
  const rawHomework = params.get("homework");
  const homeworkId = rawHomework && HOMEWORK_ID.test(rawHomework) ? rawHomework : null;
  if (sight && !homeworkId) return <Navigate to="/exercice/lecture-rythmique" replace />;
  return <ClapbackSeries key={`${cardNumber}-${sight}`} cardNumber={cardNumber} sight={sight} homeworkId={homeworkId} />;
}

function ClapbackSeries({ cardNumber, sight, homeworkId }: { cardNumber: number; sight: boolean; homeworkId: string | null }) {
  const exit = useExit(homeworkId ? "/devoirs" : "/ateliers");
  const { latencyMs, calibrated, tolerance } = useRhythmSettings();
  const session = useTapSession();
  const { tap } = session;
  const onTap = useCallback((t: number) => tap(t), [tap]);
  const [skipCalibration, setSkipCalibration] = useState(false);
  const card = CLAPBACK_CARDS.find((c) => c.card === cardNumber);
  const lines = card?.lines ?? [];
  const tempo = card ? startBpm(card) : 60;
  const [lineIndex, setLineIndex] = useState(0);
  const [heard, setHeard] = useState(sight);
  const [result, setResult] = useState<ClapbackResult | null>(null);
  const [bestByLine, setBestByLine] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);
  const [submission, setSubmission] = useState<"sent" | "queued" | "error" | null>(null);

  const line = lines[lineIndex];
  if (!line) return null;
  const events = mainVoice(line);
  const beat = beatMs(tempo);
  const countIn = line.meter.beats;
  const total = totalBeats(events);
  const expected = expectedAttacksMs(events, tempo);
  const tol = toleranceMs(tolerance, events, tempo);

  async function listen() {
    await audio.unlock();
    const start = startTime();
    const first = start + countIn * beat;
    scheduleMetronome(start, countIn + total, beat, countIn);
    scheduleRhythm(first, events, beat, "clap");
    session.run("playing", first, first + total * beat + 150, () => setHeard(true));
  }

  async function play() {
    await audio.unlock();
    const start = startTime();
    const first = start + countIn * beat;
    scheduleMetronome(start, countIn + total, beat, countIn);
    setResult(null);
    session.run("tapping", first, first + total * beat + tol * 2 + 250, (taps) => {
      const kept = compensateLatency(taps, latencyMs).filter((t) => t > -beat / 2 && t < total * beat + beat / 2);
      const graded = gradeTaps(expected, kept, tol);
      setResult(graded);
      if (line) setBestByLine((b) => ({ ...b, [line.id]: Math.max(b[line.id] ?? 0, graded.accuracy) }));
    });
  }

  function nextLine() {
    if (lineIndex + 1 >= lines.length) {
      void finish();
      return;
    }
    setLineIndex(lineIndex + 1);
    setResult(null);
    setHeard(sight);
  }

  async function finish() {
    const accuracies = lines.map((l) => bestByLine[l.id] ?? 0);
    const average = accuracies.reduce((s, a) => s + a, 0) / lines.length;
    setFinished(true);
    recordActivity();
    void saveBest(sight ? "rread" : "clap1", average, seriesStars(average));
    if (homeworkId) {
      try {
        setSubmission(await enqueueSubmission({ kind: "score", homeworkId, score: average, detail: bestByLine }));
      } catch {
        setSubmission("error");
      }
    }
  }

  if (finished) {
    const average = lines.reduce((s, l) => s + (bestByLine[l.id] ?? 0), 0) / lines.length;
    return (
      <SeriesResult
        ratio={average}
        score={`${Math.round(average * 100)} %`}
        scoreLabel="de précision"
        message={`Carte ${cardNumber} terminée : ${lines.length} lignes de rythme.`}
        onContinue={exit}
      >
        {homeworkId && (
          <div className={`notice ${submission === "error" ? "error" : "mint"} mt-16`} role="status">
            <Icon name="check" size="sm" />
            <span>
              {submission === null && "Envoi du devoir…"}
              {submission === "sent" && "Devoir rendu à ton professeur."}
              {submission === "queued" && "Pas de réseau : ton devoir partira tout seul dès le retour de la connexion."}
              {submission === "error" && "Le devoir n'a pas pu être enregistré. Réessaie plus tard."}
            </span>
          </div>
        )}
      </SeriesResult>
    );
  }

  const elapsed = session.now - session.origin;
  const countdown = session.phase !== "idle" && elapsed < 0 ? Math.ceil(-elapsed / beat) : null;
  const busy = session.phase !== "idle";

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit} value={lineIndex / lines.length} count={`${lineIndex + 1}/${lines.length}`} />
        <div className="mt-12">
          <span className="chip soft">{sight ? "Lecture rythmique à vue" : heard ? "À toi de frapper !" : "Écoute puis refrappe"}</span>
          <h1 className="t-h1 mt-12">{session.phase === "playing" ? "Écoute bien…" : heard ? "À toi de frapper !" : "Écoute le rythme"}</h1>
        </div>
        {!calibrated && !skipCalibration && <CalibrationPrompt onSkip={() => setSkipCalibration(true)} />}
        <div className="card mt-16">
          <div className="row between t-cap muted">
            <span>
              {line.meter.beats}/{line.meter.unit} · noire = {tempo}
            </span>
            <span>
              Carte {cardNumber} · ligne {lineIndex + 1}
            </span>
          </div>
          <div className="mt-12">
            <RhythmStaff key={line.id} line={line} label={`Carte ${cardNumber}, ligne ${lineIndex + 1}, mesure à ${line.meter.beats}/${line.meter.unit}`} />
          </div>
          <div className="mt-16">
            <Timeline expected={expected} result={result} liveTaps={session.liveTaps[0]} totalMs={total * beat} />
          </div>
        </div>

        <div className="center mt-16" aria-live="polite" style={{ minHeight: 56 }}>
          {countdown !== null && <div className="count-big">{countdown}</div>}
          {session.phase === "tapping" && countdown === null && <div className="t-h2 teal">Frappe !</div>}
          {result && session.phase === "idle" && (
            <div className="col gap-4" style={{ alignItems: "center" }}>
              <Stars value={clapbackStars(result.accuracy)} max={3} size={22} />
              <div className="t-label">
                {Math.round(result.accuracy * 100)} % · {TENDENCY_TEXT[result.tendency]}
              </div>
            </div>
          )}
        </div>

        <div className="mt-8">
          <TapPad
            onTap={onTap}
            tone="wood"
            label="Tambour : frappe le rythme"
            disabled={session.phase !== "tapping"}
            keyCode="Space"
            caption="Touche le tambour ou appuie sur Espace"
          />
        </div>

        <div className="actions stretch">
          {result && !busy ? (
            <div className="row gap-12">
              <Button variant="soft" className="grow" onClick={() => void play()}>
                Réessayer
              </Button>
              <Button className="grow" onClick={nextLine}>
                {lineIndex + 1 >= lines.length ? "Mon bilan" : "Ligne suivante"}
              </Button>
            </div>
          ) : (
            <div className="row gap-12">
              {!sight && (
                <Button variant="soft" icon="play" className="grow" disabled={busy} onClick={() => void listen()}>
                  {heard ? "Réécouter" : "Écouter"}
                </Button>
              )}
              <Button className="grow" disabled={busy || !heard} onClick={() => void play()}>
                À moi !
              </Button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
