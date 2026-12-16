import { useState } from "react";
import { Navigate, useParams } from "react-router";
import { type EarGame, type EarQuestion, generateEarQuestion } from "@musikids/music-core/exercises/earTraining";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { createRng, randomSeed } from "@musikids/music-core/music/random";
import { audio } from "../../../services/audio/AudioEngine";
import { recordActivity } from "../../../services/progress/activity";
import { saveBest } from "../../../services/progress/bests";
import { Button } from "../../../ui/components/Button";
import { Icon } from "../../../ui/components/Icon";
import { ExerciseBar } from "../../../ui/components/TopBar";
import { ChoiceGrid } from "../../shared/ChoiceGrid";
import { useNaming, usePlayer } from "../../shared/playback";
import { SeriesResult } from "../SeriesResult";
import { useExit } from "../useExit";

const SERIES_LENGTH = 10;
const REPLAYS = 2;
const GAMES: Record<EarGame, { title: string; done: string }> = {
  intervals: { title: "Intervalles", done: "Tu reconnais de mieux en mieux les intervalles." },
  chords: { title: "Accords", done: "Ton oreille sait reconnaître les couleurs des accords." },
  notes: { title: "Notes à l'oreille", done: "Tu retrouves les notes à partir du Do." },
};

function isGame(value: string | undefined): value is EarGame {
  return value === "intervals" || value === "chords" || value === "notes";
}

/** 4.1 Écouter → choisir → valider, puis 4.2 fin de série. */
export default function EarQuizPage() {
  const { game } = useParams();
  if (!isGame(game)) return <Navigate to="/ateliers" replace />;
  return <EarSeries key={game} game={game} />;
}

function newSeries(game: EarGame, naming: "latin" | "letters"): EarQuestion[] {
  const rng = createRng(randomSeed());
  return Array.from({ length: SERIES_LENGTH }, () => generateEarQuestion(rng, game, naming));
}

function EarSeries({ game }: { game: EarGame }) {
  const exit = useExit();
  const naming = useNaming();
  const { playing, play } = usePlayer();
  const [questions, setQuestions] = useState(() => newSeries(game, naming));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [listens, setListens] = useState(0);
  const [mistakes, setMistakes] = useState<EarQuestion[]>([]);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);

  const question = questions[index];

  function listen() {
    if (!question) return;
    setListens((n) => n + 1);
    void play(() => audio.playSequence(question.sequence, game === "chords" ? 650 : 800));
  }

  function validate() {
    if (!question || selected === null) return;
    setRevealed(true);
    if (selected === question.answerId) setCorrect((n) => n + 1);
    else setMistakes((m) => [...m, question]);
  }

  function next() {
    if (index + 1 >= questions.length) {
      const ratio = correct / questions.length;
      recordActivity();
      void saveBest(game, ratio, seriesStars(ratio));
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setSelected(null);
    setRevealed(false);
    setListens(0);
  }

  function restart(list: EarQuestion[]) {
    setQuestions(list);
    setIndex(0);
    setSelected(null);
    setRevealed(false);
    setListens(0);
    setMistakes([]);
    setCorrect(0);
    setFinished(false);
  }

  if (finished) {
    return (
      <SeriesResult
        ratio={correct / questions.length}
        score={`${correct}/${questions.length}`}
        message={GAMES[game].done}
        extra={{ value: `+${correct * 3}`, label: "notes gagnées" }}
        mistakes={mistakes.length}
        onRetryMistakes={() => restart(mistakes)}
        onContinue={exit}
      />
    );
  }
  if (!question) return null;

  const replaysLeft = REPLAYS - Math.max(0, listens - 1);

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={exit} value={index / questions.length} count={`${index + 1}/${questions.length}`} />
        <h1 className="t-h1 center mt-24">{question.prompt}</h1>
        <div className="listen-disc mt-32">
          <button type="button" onClick={listen} disabled={playing || (listens > 0 && replaysLeft <= 0)} aria-label={listens === 0 ? "Écouter" : "Réécouter"}>
            <Icon name="play" style={{ width: 44, height: 44, marginLeft: 6 }} />
          </button>
        </div>
        <div className="center mt-24">
          {listens > 0 && (
            <Button variant="ghost" onClick={listen} disabled={playing || replaysLeft <= 0}>
              <Icon name="replay" size="sm" />
              Réécouter ({replaysLeft})
            </Button>
          )}
          {listens === 0 && <p className="t-cap muted">Touche le bouton pour écouter.</p>}
        </div>
        <div className="mt-16">
          <ChoiceGrid
            label={question.prompt}
            choices={question.choices}
            selected={selected}
            onSelect={setSelected}
            answerId={question.answerId}
            revealed={revealed}
          />
        </div>
        <div aria-live="polite" className="center mt-16">
          {revealed && (
            <span className={`notice ${selected === question.answerId ? "mint" : "amber"}`} style={{ display: "inline-flex" }}>
              {selected === question.answerId ? `Bravo ! ${question.feedback}` : question.feedback}
            </span>
          )}
        </div>
        <div className="actions stretch">
          {revealed ? (
            <Button block onClick={next}>
              {index + 1 >= questions.length ? "Voir mon résultat" : "Question suivante"}
            </Button>
          ) : (
            <Button block onClick={validate} disabled={selected === null || listens === 0}>
              Valider
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
