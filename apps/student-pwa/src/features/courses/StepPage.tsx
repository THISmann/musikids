import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { formatDecimal, quizPassed, quizStars, STEP_QUIZ_LENGTH, STEP_QUIZ_PASS } from "@musikids/music-core/exercises/scoring";
import { buildStepQuiz, type QuizQuestion, topicsToReview } from "@musikids/music-core/exercises/stepQuiz";
import { parseNote } from "@musikids/music-core/music/notes";
import { createRng, randomSeed } from "@musikids/music-core/music/random";
import type { CourseModule, LessonBlock, RichText, Step } from "../../services/api/contracts";
import { recordActivity } from "../../services/progress/activity";
import { reportLesson } from "../../services/progress/practice";
import { useProgress } from "../../services/progress/progressStore";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { Stars } from "../../ui/components/controls";
import { FigureView } from "../../ui/components/Figure";
import { Icon, Illustration, Mascot } from "../../ui/components/Icon";
import { Staff } from "@musikids/music-core/react/Staff";
import { ExerciseBar } from "../../ui/components/TopBar";
import { ChoiceGrid } from "../shared/ChoiceGrid";
import { playBeats, playNoteTexts, useNaming, usePlayer } from "../shared/playback";
import { ErrorState, LoadingState } from "../shared/states";
import { useCurriculum } from "../shared/useLearningData";
import { stepState } from "./roadmap";

type Phase = { kind: "lesson" } | { kind: "quiz"; quiz: QuizQuestion[] } | { kind: "result"; quiz: QuizQuestion[]; answers: string[] };

function quizScore(quiz: readonly QuizQuestion[], answers: readonly string[]): number {
  return quiz.filter((q, i) => answers[i] === q.answerId).length;
}

/** 3.4 Leçon → 3.5 Quiz → 3.6 Réussi / 3.7 Presque. */
export default function StepPage() {
  const { moduleId, stepId } = useParams();
  const guest = useSession((s) => s.status === "guest");
  const { curriculum, status, progress, retry } = useCurriculum();
  const progressLoaded = useProgress((s) => s.loaded);

  if (status === "error" && !curriculum) {
    return (
      <main id="main" className="exercise">
        <div className="content">
          <ErrorState onRetry={retry} />
        </div>
      </main>
    );
  }
  if (!curriculum || !progressLoaded) return <LoadingState />;

  const module = curriculum.modules.find((m) => m.id === moduleId);
  const step = module?.steps.find((s) => s.id === stepId);
  if (!module || !step) return <Navigate to="/cours" replace />;

  // Pas de saut d'étape, et en mode découverte seulement les étapes gratuites.
  const state = stepState(step, module, progress, guest);
  if (state === "locked" || state === "account") return <Navigate to={`/cours/${module.id}`} replace />;

  return <StepFlow key={step.id} module={module} step={step} />;
}

function StepFlow({ module, step }: { module: CourseModule; step: Step }) {
  const navigate = useNavigate();
  const naming = useNaming();
  const record = useProgress((s) => s.record);
  const [phase, setPhase] = useState<Phase>({ kind: "lesson" });
  const roadmap = `/cours/${module.id}`;
  const ready = step.lesson.length > 0 && step.bank.questions.length + step.bank.generators.length * STEP_QUIZ_LENGTH >= STEP_QUIZ_LENGTH;

  function startQuiz() {
    if (phase.kind === "lesson") reportLesson(step.id);
    setPhase({ kind: "quiz", quiz: buildStepQuiz(createRng(randomSeed()), step.bank, naming) });
  }

  if (!ready) {
    return (
      <main id="main" className="exercise bg-mint-top">
        <div className="content center">
          <ExerciseBar onClose={() => void navigate(roadmap)} />
          <Mascot size={110} className="mt-32" />
          <h1 className="t-h1 mt-16">{step.title}</h1>
          <p className="t-body muted mt-8">Ce cours arrive bientôt ! En attendant, entraîne-toi dans les ateliers.</p>
          <div className="actions stretch">
            <Button block onClick={() => void navigate("/ateliers")}>
              Aller aux ateliers
            </Button>
            <Button block variant="soft" onClick={() => void navigate(roadmap)}>
              Retour à la route
            </Button>
          </div>
        </div>
      </main>
    );
  }

  if (phase.kind === "lesson") {
    return <LessonView module={module} step={step} onClose={() => void navigate(roadmap)} onQuiz={startQuiz} />;
  }
  if (phase.kind === "quiz") {
    return (
      <QuizView
        step={step}
        quiz={phase.quiz}
        onClose={() => void navigate(roadmap)}
        onDone={(answers) => {
          recordActivity();
          void record(step.id, quizScore(phase.quiz, answers));
          setPhase({ kind: "result", quiz: phase.quiz, answers });
        }}
      />
    );
  }
  return (
    <ResultView
      module={module}
      step={step}
      quiz={phase.quiz}
      answers={phase.answers}
      onRoadmap={() => void navigate(roadmap, { replace: true })}
      onNext={(next) => void navigate(`${roadmap}/etape/${next.id}`, { replace: true })}
      onReread={() => setPhase({ kind: "lesson" })}
      onRetry={startQuiz}
    />
  );
}

// ---------- 3.4 Leçon ----------

function Rich({ content }: { content: RichText }) {
  return (
    <>
      {content.map((seg, i) => (seg.strong ? <b key={i}>{seg.text}</b> : <span key={i}>{seg.text}</span>))}
    </>
  );
}

function LessonBlockView({ block }: { block: LessonBlock }) {
  const { playing, play } = usePlayer();
  switch (block.type) {
    case "text":
      return (
        <p className="t-body mt-16">
          <Rich content={block.content} />
        </p>
      );
    case "tip":
      return (
        <div className="tile a-mint row gap-12 mt-16" style={{ padding: "10px 14px" }}>
          <Illustration name="mascot" width={34} height={40} style={{ color: "var(--teal-600)", flex: "none" }} />
          <span className="t-cap">
            <Rich content={block.content} />
          </span>
        </div>
      );
    case "figures":
      return (
        <div className="card figure-card mt-16">
          {block.items.map((item, i) => (
            <div key={item.symbol} className={`figure-item${block.highlight === i ? " on" : ""}`}>
              <Illustration name={item.symbol} width={item.symbol === "n-8" ? 44 : 22} height={54} style={{ color: "var(--ink-900)" }} />
              <div className="t-label">{item.label}</div>
              <div className="row gap-4" style={{ justifyContent: "center" }} aria-hidden="true">
                {Array.from({ length: Math.max(1, Math.round(item.beats)) }, (_, k) => (
                  <i key={k} className="dot bg-teal" />
                ))}
              </div>
              <div className="t-cap muted">
                {formatDecimal(item.beats)} temps
              </div>
            </div>
          ))}
        </div>
      );
    case "staff":
      return (
        <div className="card mt-16" style={{ padding: "8px 4px" }}>
          <Staff
            clef={block.clef}
            notes={block.notes.map((n) => ({ note: parseNote(n) }))}
            label={`Portée en clé de ${block.clef === "treble" ? "sol" : "fa"} avec ${block.notes.length} notes`}
          />
        </div>
      );
    case "listen": {
      const { notes, beats } = block;
      return (
        <Button
          variant="soft"
          block
          icon="play"
          className="mt-16"
          disabled={playing}
          onClick={() => void play(() => (notes ? playNoteTexts(notes) : playBeats(beats ?? [1, 1, 1, 1])))}
        >
          {playing ? "Écoute…" : block.label}
        </Button>
      );
    }
  }
}

function LessonView({ module, step, onClose, onQuiz }: { module: CourseModule; step: Step; onClose: () => void; onQuiz: () => void }) {
  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={onClose}>
          <span className="chip soft">
            {module.name} · étape {step.number} · le cours
          </span>
        </ExerciseBar>
        <h1 className="t-h1 mt-12">{step.title}</h1>
        {step.lesson.map((block, i) => (
          <LessonBlockView key={i} block={block} />
        ))}
        <div className="actions row-actions">
          <Button variant="outline" onClick={onClose} style={{ padding: "0 18px" }}>
            Retour
          </Button>
          <Button className="grow" onClick={onQuiz}>
            Je passe le quiz
          </Button>
        </div>
      </div>
    </main>
  );
}

// ---------- 3.5 Quiz ----------

function QuizView({ step, quiz, onClose, onDone }: { step: Step; quiz: QuizQuestion[]; onClose: () => void; onDone: (answers: string[]) => void }) {
  const [answers, setAnswers] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const index = answers.length - (revealed ? 1 : 0);
  const question = quiz[index];
  if (!question) return null;

  function validate() {
    if (selected === null) return;
    setAnswers((prev) => [...prev, selected]);
    setRevealed(true);
  }

  function next() {
    if (answers.length >= quiz.length) {
      onDone(answers);
      return;
    }
    setSelected(null);
    setRevealed(false);
  }

  const correct = revealed && selected === question.answerId;

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <ExerciseBar onClose={onClose} value={answers.length / quiz.length} count={`${index + 1}/${quiz.length}`} />
        <div className="row gap-8 mt-8 wrap">
          <span className="chip soft">Quiz · étape {step.number}</span>
          <span className="chip amber">
            {STEP_QUIZ_PASS}/{STEP_QUIZ_LENGTH} pour passer
          </span>
        </div>
        <div className="quiz-track mt-16" aria-hidden="true">
          {quiz.map((q, i) => (
            <i key={q.id} className={i < answers.length ? (answers[i] === q.answerId ? "ok" : "ko") : i === index ? "now" : ""} />
          ))}
        </div>
        <h2 className="t-h1 center mt-32" id="quiz-q">
          {question.prompt}
        </h2>
        {question.figure && (
          <div className="mt-16">
            <FigureView figure={question.figure} large />
          </div>
        )}
        <div className="mt-24">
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
            <span className={`notice ${correct ? "mint" : "amber"}`} style={{ display: "inline-flex" }}>
              {correct ? "Bravo, c'est juste !" : "Pas tout à fait : la bonne réponse est en vert."}
            </span>
          )}
        </div>
        <div className="actions stretch">
          {revealed ? (
            <Button block onClick={next}>
              {answers.length >= quiz.length ? "Voir mon résultat" : "Question suivante"}
            </Button>
          ) : (
            <Button block onClick={validate} disabled={selected === null}>
              Valider
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}

// ---------- 3.6 / 3.7 Résultat ----------

function ResultView({
  module,
  step,
  quiz,
  answers,
  onRoadmap,
  onNext,
  onReread,
  onRetry,
}: {
  module: CourseModule;
  step: Step;
  quiz: QuizQuestion[];
  answers: string[];
  onRoadmap: () => void;
  onNext: (next: Step) => void;
  onReread: () => void;
  onRetry: () => void;
}) {
  const score = quizScore(quiz, answers);
  const passed = quizPassed(score);
  const stars = quizStars(score, STEP_QUIZ_LENGTH);
  const next = module.steps.find((s) => s.number === step.number + 1);
  const [review, setReview] = useState(false);
  const mistakes = quiz.filter((q, i) => answers[i] !== q.answerId);

  if (review) {
    return (
      <main id="main" className="exercise bg-soft">
        <div className="content">
          <ExerciseBar onClose={() => setReview(false)}>
            <span className="t-h2">Mes erreurs</span>
          </ExerciseBar>
          <ul style={{ listStyle: "none" }} className="col gap-12 mt-16">
            {mistakes.map((q) => {
              const answer = q.choices.find((c) => c.id === q.answerId);
              return (
                <li key={q.id} className="card" style={{ padding: 16 }}>
                  <div className="t-label">{q.prompt}</div>
                  {q.figure && (
                    <div className="mt-8">
                      <FigureView figure={q.figure} />
                    </div>
                  )}
                  <div className="row gap-8 mt-8">
                    <Icon name="check" size="sm" label="Bonne réponse" style={{ color: "var(--success)" }} />
                    <div className="t-body">{answer?.figure ? <FigureView figure={answer.figure} /> : answer?.label}</div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="actions stretch">
            <Button block onClick={() => setReview(false)}>
              J'ai compris
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main id="main" className={`exercise ${passed ? "bg-mint-top" : "bg-peach-top"}`}>
      <div className="content center">
        <Mascot size={110} className="mt-24" />
        <h1 className="t-display mt-12">{passed ? "Étape réussie !" : "Presque !"}</h1>
        <div className="big-score mt-16" aria-label={`${score} sur ${STEP_QUIZ_LENGTH}`}>
          {score}
          <small>/{STEP_QUIZ_LENGTH}</small>
        </div>
        <div className="mt-12">
          <Stars value={stars} size={32} />
        </div>
        <div className="t-cap muted mt-8">{formatDecimal(stars)} étoiles sur 5</div>

        {passed ? (
          next && (
            <button type="button" className="card row gap-12 mt-24" style={{ padding: 14, textAlign: "left", width: "100%" }} onClick={() => onNext(next)}>
              <span className="avatar a-mint" style={{ color: "var(--teal-700)" }} aria-hidden="true">
                {next.number}
              </span>
              <span className="grow">
                <span className="t-cap teal" style={{ display: "block" }}>
                  Débloquée !
                </span>
                <span className="t-label">
                  Étape {next.number} · {next.title}
                </span>
              </span>
              <Icon name="chev" />
            </button>
          )
        ) : (
          <div className="tile a-sand mt-24" style={{ padding: "14px 16px", textAlign: "left" }}>
            <div className="t-label">
              Il faut {STEP_QUIZ_PASS}/{STEP_QUIZ_LENGTH} (3,5 étoiles) pour passer à l'étape {step.number + 1}.
            </div>
            {mistakes.length > 0 && <div className="t-cap muted mt-8">À revoir : {topicsToReview(quiz, answers).join(" ; ")}.</div>}
          </div>
        )}

        <div className="actions stretch">
          {passed ? (
            <>
              <Button block onClick={onRoadmap}>
                Continuer la route
              </Button>
              {mistakes.length > 0 && (
                <Button variant="ghost" onClick={() => setReview(true)}>
                  Revoir {mistakes.length > 1 ? `mes ${mistakes.length} erreurs` : "mon erreur"}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button block onClick={onReread}>
                Relire le cours
              </Button>
              <Button block variant="soft" onClick={onRetry}>
                Refaire le quiz
              </Button>
              <p className="t-cap muted center">De nouvelles questions à chaque essai.</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
