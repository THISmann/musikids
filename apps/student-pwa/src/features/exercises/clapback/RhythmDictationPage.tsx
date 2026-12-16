import { useState } from "react";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { createRng, randomSeed, shuffle } from "@musikids/music-core/music/random";
import { attackBeats, beatMs, totalBeats } from "@musikids/music-core/music/rhythm";
import { DICTATION_LINES, mainVoice, type TableLine } from "@musikids/music-core/music/rhythmTable";
import { RhythmStaff } from "@musikids/music-core/react/RhythmStaff";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button } from "../../../ui/components/Button";
import { Icon } from "../../../ui/components/Icon";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { usePlayer } from "../../shared/playback";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";
import { scheduleMetronome, scheduleRhythm, startTime } from "./rhythmAudio";

const TEMPO = 60;
const LENGTH = 8;
const LISTENS = 3;

/** Ce que l'oreille entend : deux écritures de même empreinte ne sont pas proposées ensemble. */
const sound = (line: TableLine) => attackBeats(mainVoice(line)).join(" ");

interface Question {
  answer: TableLine;
  choices: TableLine[];
}

function buildSeries(): Question[] {
  const rng = createRng(randomSeed());
  const all = DICTATION_LINES;
  return shuffle(rng, all)
    .slice(0, LENGTH)
    .map((answer) => {
      const sameMeter = all.filter((l) => sound(l) !== sound(answer) && l.meter.beats === answer.meter.beats);
      return { answer, choices: shuffle(rng, [answer, ...shuffle(rng, sameMeter).slice(0, 2)]) };
    });
}

/** Dictée rythmique : écouter un rythme et retrouver son écriture. */
export default function RhythmDictationPage() {
  const exit = useExit();
  const { playing, play } = usePlayer();
  const [series] = useState(buildSeries);
  const [index, setIndex] = useState(0);
  const [listens, setListens] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);

  const question = series[index];

  function listen() {
    if (!question) return;
    setListens((l) => l + 1);
    const line = question.answer;
    const beat = beatMs(TEMPO);
    void play(() => {
      const margin = 250;
      const start = startTime(margin);
      const count = line.meter.beats;
      scheduleMetronome(start, count, beat, count);
      scheduleRhythm(start + count * beat, mainVoice(line), beat, "clap");
      return margin + (count + totalBeats(mainVoice(line))) * beat;
    });
  }

  function validate() {
    if (!question || !selected) return;
    setRevealed(true);
    if (selected === question.answer.id) setCorrect((c) => c + 1);
  }

  function next() {
    if (index + 1 >= series.length) {
      const ratio = correct / series.length;
      recordActivity();
      void saveBest("rdict", ratio, seriesStars(ratio));
      setDone(true);
      return;
    }
    setIndex(index + 1);
    setListens(0);
    setSelected(null);
    setRevealed(false);
  }

  if (done) {
    return (
      <SeriesResult
        ratio={correct / series.length}
        score={`${correct}/${series.length}`}
        message="Ton oreille sait déjà écrire les rythmes."
        onContinue={exit}
      />
    );
  }
  if (!question) return null;

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit} value={index / series.length} count={`${index + 1}/${series.length}`} />
        <span className="chip soft mt-8" style={{ alignSelf: "flex-start" }}>
          Dictée rythmique
        </span>
        <h1 className="t-h1 mt-12">Écoute, puis choisis le bon rythme</h1>
        <div className="row gap-12 mt-16">
          <button
            type="button"
            className="icon-btn primary"
            style={{ width: 56, height: 56 }}
            onClick={listen}
            disabled={playing || listens >= LISTENS}
            aria-label="Écouter le rythme"
          >
            <Icon name="play" />
          </button>
          <div className="grow">
            <div className="t-label">Écouter le rythme</div>
            <div className="t-cap muted">
              {listens >= LISTENS ? "Plus d'écoute" : `Encore ${LISTENS - listens} écoute${LISTENS - listens > 1 ? "s" : ""}`}
            </div>
          </div>
        </div>
        <div className="col gap-12 mt-16" role="radiogroup" aria-label="Choisis le rythme entendu">
          {question.choices.map((line, i) => {
            const isAnswer = revealed && line.id === question.answer.id;
            const isWrong = revealed && line.id === selected && line.id !== question.answer.id;
            return (
              <button
                key={line.id}
                type="button"
                role="radio"
                aria-checked={selected === line.id}
                aria-label={`Rythme ${i + 1}${isAnswer ? ", bonne réponse" : ""}${isWrong ? ", ta réponse, incorrecte" : ""}`}
                disabled={revealed || listens === 0}
                className={`answer${isAnswer ? " correct" : ""}${isWrong ? " wrong" : ""}`}
                style={{ justifyContent: "flex-start", padding: "8px 16px" }}
                onClick={() => setSelected(line.id)}
              >
                <span className="grow" style={{ minWidth: 0 }}>
                  <RhythmStaff line={line} label={`Rythme ${i + 1}`} />
                </span>
              </button>
            );
          })}
        </div>
        <div className="actions stretch">
          {revealed ? (
            <Button block onClick={next}>
              {index + 1 >= series.length ? "Voir mon résultat" : "Rythme suivant"}
            </Button>
          ) : (
            <Button block disabled={!selected} onClick={validate}>
              Valider
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
