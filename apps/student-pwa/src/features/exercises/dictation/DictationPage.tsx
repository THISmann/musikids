import { useState } from "react";
import { useSearchParams } from "react-router";
import { type DictationResult, dictationLevel, generateMelody, gradeDictation } from "@musikids/music-core/exercises/dictation";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { degreeName, diatonicIndex, formatNote, type Note } from "@musikids/music-core/music/notes";
import { createRng, randomSeed } from "@musikids/music-core/music/random";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button } from "../../../ui/components/Button";
import { Icon } from "../../../ui/components/Icon";
import { Staff, type StaffNote } from "@musikids/music-core/react/Staff";
import { slotX, staffWidth } from "@musikids/music-core/music/staffLayout";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { playNoteTexts, useNaming, usePlayer } from "../../shared/playback";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";

const DICTATIONS = 8;
const MARK_COLOR = { given: "#9AA5A5", correct: "var(--success)", octave: "var(--warning)", wrong: "var(--error)", missing: "var(--error)" } as const;

/** 4.8 Dictée mélodique en clé de sol, puis 4.9 correction. */
export default function DictationPage() {
  const [params] = useSearchParams();
  const levelId = params.get("niveau") === "d2" ? "d2" : "d1";
  return <DictationSeries key={levelId} levelId={levelId} />;
}

function DictationSeries({ levelId }: { levelId: "d1" | "d2" }) {
  const exit = useExit();
  const naming = useNaming();
  const level = dictationLevel(levelId);
  const { playing, play } = usePlayer();
  const [index, setIndex] = useState(0);
  const [melody, setMelody] = useState(() => generateMelody(createRng(randomSeed()), level));
  const [answer, setAnswer] = useState<(Note | null)[]>(() => [melody[0] ?? null, ...Array<null>(level.length - 1).fill(null)]);
  const [active, setActive] = useState(1);
  const [listens, setListens] = useState(0);
  const [result, setResult] = useState<DictationResult | null>(null);
  const [points, setPoints] = useState({ score: 0, max: 0 });
  const [done, setDone] = useState(false);

  const melodyText = melody.map(formatNote);
  const first = melody[0];

  function listen() {
    setListens((l) => l + 1);
    void play(() => playNoteTexts(melodyText, 750));
  }

  function place(slot: number, note: Note) {
    if (result || slot === 0) return;
    setAnswer((a) => a.map((n, i) => (i === slot ? note : n)));
  }

  function clearActive() {
    if (result || active === 0) return;
    setAnswer((a) => a.map((n, i) => (i === active ? null : n)));
  }

  function validate() {
    const graded = gradeDictation(melody, answer);
    setResult(graded);
    setPoints((p) => ({ score: p.score + graded.score, max: p.max + graded.max }));
  }

  function next() {
    if (index + 1 >= DICTATIONS) {
      const ratio = points.max ? points.score / points.max : 0;
      recordActivity();
      void saveBest("dictation", ratio, seriesStars(ratio));
      setDone(true);
      return;
    }
    const nextMelody = generateMelody(createRng(randomSeed()), level);
    setIndex(index + 1);
    setMelody(nextMelody);
    setAnswer([nextMelody[0] ?? null, ...Array<null>(level.length - 1).fill(null)]);
    setActive(1);
    setListens(0);
    setResult(null);
  }

  if (done) {
    return (
      <SeriesResult
        ratio={points.max ? points.score / points.max : 0}
        score={`${points.score.toLocaleString("fr-FR")}/${points.max}`}
        scoreLabel="notes trouvées"
        message="Écrire ce qu'on entend, c'est le super-pouvoir des musiciens."
        onContinue={exit}
      />
    );
  }

  const staffNotes: (StaffNote | null)[] = answer.map((note, i) => {
    if (!note) return null;
    if (result) return { note, color: MARK_COLOR[result.marks[i] ?? "missing"] };
    if (i === 0) return { note, color: MARK_COLOR.given };
    return { note, color: "var(--teal-600)" };
  });
  const width = staffWidth(level.length);
  const complete = answer.every((n) => n !== null);
  const found = result ? result.marks.filter((m) => m === "correct").length : 0;
  const tipIndex = result ? result.marks.findIndex((m) => m === "wrong" || m === "octave" || m === "missing") : -1;
  const tipNote = tipIndex >= 0 ? melody[tipIndex] : undefined;
  const firstName = first ? degreeName(first.degree, naming) : "";

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit} value={index / DICTATIONS} count={`${index + 1}/${DICTATIONS}`} />
        {result ? (
          <>
            <h1 className="t-h1 mt-16">
              {found} note{found > 1 ? "s" : ""} juste{found > 1 ? "s" : ""} sur {result.max} {found === result.max ? "!" : ""}
            </h1>
            <p className="t-cap muted mt-8">La note grise était donnée.</p>
          </>
        ) : (
          <>
            <div className="row gap-8 mt-8 wrap">
              <span className="chip soft">Dictée mélodique</span>
              <span className="chip soft">Do majeur · {level.length} notes</span>
            </div>
            <h1 className="t-h1 mt-16">Écoute, puis écris la mélodie</h1>
            <div className="row gap-12 mt-16">
              <button
                type="button"
                className="icon-btn primary"
                style={{ width: 56, height: 56 }}
                onClick={listen}
                disabled={playing || listens >= level.listens}
                aria-label="Écouter la mélodie"
              >
                <Icon name="play" />
              </button>
              <div className="grow">
                <div className="t-label">Écouter la mélodie</div>
                <div className="t-cap muted">
                  {listens >= level.listens ? "Plus d'écoute" : `Encore ${level.listens - listens} écoute${level.listens - listens > 1 ? "s" : ""}`}
                </div>
              </div>
              <span className="chip amber">1ʳᵉ note : {firstName}</span>
            </div>
          </>
        )}

        <div className="card mt-16" style={{ padding: "10px 8px 12px" }}>
          <Staff
            clef="treble"
            notes={staffNotes}
            label={`Portée de la dictée, ${level.length} colonnes. Flèches haut et bas pour monter ou descendre la note, gauche et droite pour changer de colonne.`}
            guides={!result}
            activeSlot={result ? undefined : active}
            lockedSlots={[0]}
            {...(result ? {} : { onPlace: place, onSelectSlot: setActive })}
          />
          {result ? (
            <div className="name-boxes" style={{ height: 64 }}>
              {melody.map((note, i) => {
                const mark = result.marks[i];
                const given = answer[i];
                const left = `${(slotX(i) / width) * 100}%`;
                const ok = mark === "correct" || mark === "given";
                return (
                  <div key={i}>
                    <span className={`name-box ${mark === "given" ? "" : ok ? "correct" : "wrong"}`} style={{ left }}>
                      {given ? ok ? degreeName(given.degree, naming) : <s>{degreeName(given.degree, naming)}</s> : "–"}
                      {mark === "correct" && <Icon name="check" style={{ width: 14, height: 14 }} />}
                    </span>
                    {!ok && (
                      <span className="name-fix" style={{ left }}>
                        → {degreeName(note.degree, naming)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="t-cap muted center mt-12">Touche la portée pour poser une note, glisse-la pour la monter ou la descendre.</p>
          )}
        </div>

        {result ? (
          <>
            <div className="grid-2 mt-16">
              <Button variant="soft" icon="play" disabled={playing} onClick={() => void play(() => playNoteTexts(melodyText, 750))}>
                Correction
              </Button>
              <Button
                variant="outline"
                icon="play"
                disabled={playing}
                onClick={() => void play(() => playNoteTexts(answer.flatMap((n) => (n ? [formatNote(n)] : [])), 750))}
              >
                Ma version
              </Button>
            </div>
            {tipNote && first && (
              <div className="tile a-sand mt-16" style={{ padding: "12px 14px" }}>
                <span className="t-cap">
                  {result.marks[tipIndex] === "octave" ? "Bon nom, mais pas à la bonne hauteur : " : `La note ${tipIndex + 1} est `}
                  le <b>{degreeName(tipNote.degree, naming)}</b>
                  {diatonicIndex(tipNote) > diatonicIndex(first) ? `, plus aigu que le ${firstName} de départ.` : diatonicIndex(tipNote) < diatonicIndex(first) ? `, plus grave que le ${firstName} de départ.` : "."}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="row gap-8 mt-16" style={{ justifyContent: "flex-end" }}>
            <Button variant="ghost" icon="close" onClick={clearActive}>
              Effacer la note
            </Button>
          </div>
        )}

        <div className="actions stretch">
          {result ? (
            <Button block onClick={next}>
              {index + 1 >= DICTATIONS ? "Voir mon résultat" : "Dictée suivante"}
            </Button>
          ) : (
            <Button block disabled={!complete || listens === 0} onClick={validate}>
              Valider
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
