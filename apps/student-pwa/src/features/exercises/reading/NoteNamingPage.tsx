import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { generateNamingQuestion, gradeNaming, namingHint, namingLevel } from "@musikids/music-core/exercises/noteNaming";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { DEGREES, type Degree, degreeName, formatNote, type Note } from "@musikids/music-core/music/notes";
import { createRng, randomSeed } from "@musikids/music-core/music/random";
import type { Clef } from "@musikids/music-core/music/staff";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { useSession } from "../../../services/session/sessionStore";
import { Button } from "../../../ui/components/Button";
import { Segmented } from "../../../ui/components/controls";
import { Icon } from "../../../ui/components/Icon";
import { Staff } from "@musikids/music-core/react/Staff";
import { slotX, staffWidth } from "@musikids/music-core/music/staffLayout";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { AccountRequiredSheet } from "../../classes/LockedClassSheet";
import { playNoteTexts, useNaming, usePlayer } from "../../shared/playback";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";

const ROUNDS = 10;
const NOTES_PER_ROUND = 4;
const LEVEL_BY_CLEF: Record<Clef, string> = { treble: "treble-2", bass: "bass-2" };
const CLEF_OPTIONS = [
  { value: "treble", label: "Clé de sol" },
  { value: "bass", label: "Clé de fa" },
] as const;

/** 4.6 / 4.7 Écris le nom des notes, en clé de sol ou de fa. */
export default function NoteNamingPage() {
  const [params] = useSearchParams();
  const clef: Clef = params.get("clef") === "bass" ? "bass" : "treble";
  return <NamingSeries key={clef} clef={clef} />;
}

function newRound(clef: Clef): Note[] {
  return generateNamingQuestion(createRng(randomSeed()), namingLevel(LEVEL_BY_CLEF[clef]), NOTES_PER_ROUND);
}

function NamingSeries({ clef }: { clef: Clef }) {
  const exit = useExit();
  const navigate = useNavigate();
  const naming = useNaming();
  const guest = useSession((s) => s.status === "guest");
  const { playing, play } = usePlayer();
  const [round, setRound] = useState(0);
  const [notes, setNotes] = useState(() => newRound(clef));
  const [answers, setAnswers] = useState<(Degree | null)[]>(() => Array<Degree | null>(NOTES_PER_ROUND).fill(null));
  const [active, setActive] = useState(0);
  const [marks, setMarks] = useState<boolean[] | null>(null);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [done, setDone] = useState(false);
  const [accountSheet, setAccountSheet] = useState(false);

  function switchClef(next: Clef) {
    if (next === clef) return;
    if (guest && next === "bass") {
      setAccountSheet(true);
      return;
    }
    void navigate(`/exercice/lecture-notes?clef=${next}`, { replace: true });
  }

  function type(degree: Degree) {
    if (marks) return;
    const nextAnswers = answers.map((a, i) => (i === active ? degree : a));
    setAnswers(nextAnswers);
    const empty = nextAnswers.findIndex((a, i) => a === null && i > active);
    const firstEmpty = nextAnswers.findIndex((a) => a === null);
    setActive(empty >= 0 ? empty : firstEmpty >= 0 ? firstEmpty : active);
  }

  function erase() {
    if (marks) return;
    setAnswers(answers.map((a, i) => (i === active ? null : a)));
  }

  function validate() {
    const graded = gradeNaming(notes, answers);
    setMarks(graded);
    setTotalCorrect((c) => c + graded.filter(Boolean).length);
  }

  function next() {
    if (round + 1 >= ROUNDS) {
      const ratio = totalCorrect / (ROUNDS * NOTES_PER_ROUND);
      recordActivity();
      void saveBest(clef === "treble" ? "name-treble" : "name-bass", ratio, seriesStars(ratio));
      setDone(true);
      return;
    }
    setRound(round + 1);
    setNotes(newRound(clef));
    setAnswers(Array<Degree | null>(NOTES_PER_ROUND).fill(null));
    setActive(0);
    setMarks(null);
  }

  if (done) {
    const max = ROUNDS * NOTES_PER_ROUND;
    return (
      <SeriesResult
        ratio={totalCorrect / max}
        score={`${totalCorrect}/${max}`}
        scoreLabel="notes justes"
        message={`Tu lis de mieux en mieux en clé de ${clef === "treble" ? "sol" : "fa"}.`}
        onContinue={exit}
      />
    );
  }

  const width = staffWidth(NOTES_PER_ROUND);
  const firstWrong = marks ? notes.find((_, i) => !marks[i]) : undefined;
  const correctCount = marks?.filter(Boolean).length ?? 0;
  const complete = answers.every((a) => a !== null);

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit} value={round / ROUNDS} count={`${round + 1}/${ROUNDS}`} />
        <Segmented label="Clé" options={CLEF_OPTIONS} value={clef} onChange={switchClef} className="mt-8" />
        <h1 className="t-h1 mt-16">{marks ? `${correctCount} note${correctCount > 1 ? "s" : ""} juste${correctCount > 1 ? "s" : ""} sur ${NOTES_PER_ROUND}` : "Écris le nom de chaque note"}</h1>
        <div className="card mt-12" style={{ padding: "10px 8px 12px" }}>
          <Staff
            clef={clef}
            label={`Portée en clé de ${clef === "treble" ? "sol" : "fa"} avec ${NOTES_PER_ROUND} notes`}
            notes={notes.map((note, i) => ({
              note,
              color: marks ? (marks[i] ? "var(--success)" : "var(--error)") : i === active ? "var(--teal-600)" : undefined,
            }))}
          />
          <div className="name-boxes" style={{ height: marks ? 64 : 44 }}>
            {notes.map((note, i) => {
              const answer = answers[i];
              const mark = marks?.[i];
              const left = `${(slotX(i) / width) * 100}%`;
              const name = answer === null || answer === undefined ? "" : degreeName(answer, naming);
              const state = mark === undefined ? (i === active ? "active" : answer === null ? "empty" : "") : mark ? "correct" : "wrong";
              return (
                <div key={i}>
                  <button
                    type="button"
                    className={`name-box ${state}`}
                    style={{ left }}
                    onClick={() => setActive(i)}
                    disabled={Boolean(marks)}
                    aria-label={`Note ${i + 1} : ${name || "vide"}${mark === undefined ? "" : mark ? ", juste" : `, faux, c'était ${degreeName(note.degree, naming)}`}`}
                    aria-pressed={i === active && !marks}
                  >
                    {mark === false ? <s>{name}</s> : name}
                    {mark && <Icon name="check" style={{ width: 14, height: 14 }} />}
                  </button>
                  {mark === false && (
                    <span className="name-fix" style={{ left }} aria-hidden="true">
                      → {degreeName(note.degree, naming)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {marks ? (
          <>
            {firstWrong && (
              <div className="tile a-sand row gap-12 mt-16" style={{ padding: "12px 14px", alignItems: "flex-start" }}>
                <Icon name="star" size="sm" style={{ color: "var(--amber-600)", flex: "none" }} />
                <span className="t-cap">{namingHint(clef, firstWrong)}</span>
              </div>
            )}
            <Button variant="soft" block icon="play" className="mt-16" disabled={playing} onClick={() => void play(() => playNoteTexts(notes.map(formatNote)))}>
              Écouter les {NOTES_PER_ROUND} notes
            </Button>
          </>
        ) : (
          <div className="grid-4 mt-16" role="group" aria-label="Noms des notes">
            {DEGREES.map((d) => (
              <button key={d} type="button" className="answer" style={{ minHeight: 50, fontSize: 16 }} onClick={() => type(d)}>
                {degreeName(d, naming)}
              </button>
            ))}
            <button type="button" className="answer muted-key" style={{ minHeight: 50, fontSize: 13 }} onClick={erase}>
              Effacer
            </button>
          </div>
        )}

        <div className="actions stretch">
          {marks ? (
            <Button block onClick={next}>
              Continuer
            </Button>
          ) : (
            <Button block disabled={!complete} onClick={validate}>
              Valider
            </Button>
          )}
        </div>
      </div>
      <AccountRequiredSheet open={accountSheet} onClose={() => setAccountSheet(false)} />
    </main>
  );
}
