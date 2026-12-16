import { useEffect, useRef, useState } from "react";
import { Navigate, useParams } from "react-router";
import { remainingMs } from "@musikids/music-core/live/clockSync";
import { audio } from "../../services/audio/AudioEngine";
import type { ArchColor, LiveQuestion } from "../../services/api/contracts";
import { recordActivity } from "../../services/progress/activity";
import { Button, ButtonLink, IconButton } from "../../ui/components/Button";
import { ProgressBar, Spinner } from "../../ui/components/controls";
import { FigureView } from "../../ui/components/Figure";
import { Icon, Mascot } from "../../ui/components/Icon";
import { useExit } from "../exercises/useExit";
import { type LiveState, useLiveQuiz } from "./useLiveQuiz";

const QUIZ_ID = /^[a-z0-9-]{1,40}$/;
const TILE_COLORS: ArchColor[] = ["mint", "peach", "pink", "sand"];
const REACTIONS = ["Je pense que c'est ça !", "Réécoute !", "Je ne sais pas", "Bravo !"];

/** 5.1 Salle d'attente → 5.2 Question (timer synchronisé) ou 5.3 Salon d'équipe → résultats. */
export default function LiveQuizPage() {
  const { quizId } = useParams();
  if (!quizId || !QUIZ_ID.test(quizId)) return <Navigate to="/classes" replace />;
  return <LiveQuiz key={quizId} quizId={quizId} />;
}

/** Heure locale rafraîchie pour l'affichage du timer. */
function useLocalNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function LiveQuiz({ quizId }: { quizId: string }) {
  const exit = useExit("/classes");
  const { state, channel } = useLiveQuiz(quizId);
  const localNow = useLocalNow();
  const serverNow = state.offsetMs === null ? null : localNow + state.offsetMs;
  const [ready, setReady] = useState(audio.unlocked);
  const [myChoice, setMyChoice] = useState<string | null>(null);
  const playedFor = useRef<string | null>(null);
  const question = state.question;

  // Nouvelle question : on efface la réponse précédente (au rendu, sans effet).
  const [questionId, setQuestionId] = useState<string | null>(null);
  if (question && question.id !== questionId) {
    setQuestionId(question.id);
    setMyChoice(null);
  }

  // Les sons de la question partent à l'heure de départ, en heure serveur.
  useEffect(() => {
    if (!question?.sequence || !ready || state.offsetMs === null || playedFor.current === question.id) return;
    playedFor.current = question.id;
    const delay = question.startsAt - (Date.now() + state.offsetMs);
    const sequence = question.sequence;
    const id = window.setTimeout(() => audio.playSequence(sequence, 800), Math.max(0, delay));
    return () => window.clearTimeout(id);
  }, [question, ready, state.offsetMs]);

  useEffect(() => {
    if (state.end) recordActivity();
  }, [state.end]);

  async function getReady() {
    await audio.unlock();
    setReady(true);
  }

  if (state.end) {
    return (
      <main id="main" className="exercise bg-teal">
        <div className="content center">
          <Mascot size={120} className="mt-32" onDark />
          <h1 className="t-display mt-16" style={{ color: "#fff" }}>
            {state.end.rank === 1 ? "1ʳᵉ place !" : `${state.end.rank}ᵉ place`}
          </h1>
          <p className="t-body mt-8" style={{ color: "var(--mint-200)" }}>
            {state.end.score} bonne{state.end.score > 1 ? "s" : ""} réponse{state.end.score > 1 ? "s" : ""} sur {state.end.total}. Bravo pour ta participation !
          </p>
          <div className="actions stretch">
            <ButtonLink to="/classes" block variant="soft" replace>
              Retour à ma classe
            </ButtonLink>
          </div>
        </div>
      </main>
    );
  }

  if (!question || !state.lobby || serverNow === null || serverNow < question.startsAt - 1_400) {
    return <Lobby state={state} ready={ready} onReady={() => void getReady()} onExit={exit} />;
  }

  const team = state.lobby.mode === "team";
  const total = question.endsAt - question.startsAt;
  const left = remainingMs(question.endsAt, localNow, state.offsetMs ?? 0);
  const started = serverNow >= question.startsAt;
  const locked = Boolean(state.reveal) || left <= 0;

  function choose(choiceId: string) {
    if (!question || locked) return;
    if (team) {
      channel.current?.propose(question.id, choiceId);
      setMyChoice(choiceId);
      return;
    }
    if (myChoice) return;
    setMyChoice(choiceId);
    channel.current?.answer(question.id, choiceId);
  }

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <div className="topbar">
          <IconButton icon="close" label="Quitter le quiz" onClick={exit} />
          <span className="grow t-cap muted">
            Question {question.index + 1} / {question.total}
          </span>
          {!team && state.answered && (
            <span className="t-cap muted">
              {state.answered.answered} / {state.answered.total} ont répondu
            </span>
          )}
        </div>

        {team && state.team ? (
          <TeamRoom question={question} state={state} left={left} myChoice={myChoice} onChoose={choose} channelReact={(t) => channel.current?.react(question.id, t)} onValidate={(choiceId) => channel.current?.answer(question.id, choiceId)} locked={locked} />
        ) : (
          <>
            <TimerRing left={started ? left : total} total={total} />
            <h1 className="t-h1 center mt-24">{question.prompt}</h1>
            {question.figure && (
              <div className="mt-12">
                <FigureView figure={question.figure} large />
              </div>
            )}
            {question.sequence && (
              <div className="center mt-8">
                <Button variant="ghost" icon="replay" disabled={!ready} onClick={() => question.sequence && audio.playSequence(question.sequence, 800)}>
                  Réécouter
                </Button>
              </div>
            )}
            <ChoiceTiles question={question} myChoice={myChoice} state={state} onChoose={choose} disabled={!started || locked || myChoice !== null} />
            <p className="t-cap muted center mt-16" aria-live="polite">
              {state.reveal
                ? state.reveal.explanation
                : !started
                  ? "Prêt ? C'est parti dans un instant…"
                  : myChoice
                    ? "Réponse envoyée · attends la correction"
                    : left <= 0
                      ? "Temps écoulé"
                      : "Touche ta réponse"}
            </p>
          </>
        )}
      </div>
    </main>
  );
}

function Lobby({ state, ready, onReady, onExit }: { state: LiveState; ready: boolean; onReady: () => void; onExit: () => void }) {
  const lobby = state.lobby;
  const players = lobby?.players ?? [];
  const shown = players.slice(0, 11);
  const tiles = shown.length + (players.length > shown.length ? 1 : 0);
  const columns = Math.max(1, Math.min(4, tiles));
  return (
    <main id="main" className="exercise bg-teal">
      <div className="content center">
        <div className="topbar">
          <IconButton icon="close" label="Quitter le quiz" tone="white" onClick={onExit} />
        </div>
        {!lobby ? (
          <div className="mt-32">
            <Spinner label="Connexion au quiz…" />
          </div>
        ) : (
          <>
            <div className="badge-live mx-auto" style={{ justifyContent: "center" }}>
              En direct
            </div>
            <h1 className="t-display mt-12" style={{ color: "#fff" }}>
              {lobby.title}
            </h1>
            <p className="t-cap mt-8" style={{ color: "var(--mint-200)" }}>
              {lobby.teacher} · {lobby.className} · {lobby.questionCount} questions
            </p>
            <ul
              className="grid-4 mt-32"
              style={{
                listStyle: "none",
                justifyItems: "center",
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                maxWidth: columns * 90,
                marginInline: "auto",
              }}
              aria-label={`${players.length} élèves connectés`}>
              {shown.map((p, i) => (
                <li key={i} className={`avatar a-${p.color}`} style={p.me ? { boxShadow: "0 0 0 3px #fff" } : undefined} aria-label={p.me ? "Toi" : undefined}>
                  {p.initial}
                </li>
              ))}
              {players.length > shown.length && (
                <li className="avatar" style={{ border: "2px dashed rgba(255,255,255,.5)", color: "#fff" }}>
                  +{players.length - shown.length}
                </li>
              )}
            </ul>
            <div className="tile row gap-12 mt-32" style={{ background: "rgba(255,255,255,.12)", textAlign: "left" }}>
              <Icon name={ready ? "check" : "speaker"} style={{ color: "var(--mint-300)" }} />
              <span className="t-cap grow">{ready ? "Sons chargés · tu es prêt" : "Active le son pour entendre les questions"}</span>
              {!ready && (
                <Button variant="pill" onClick={onReady}>
                  Je suis prêt
                </Button>
              )}
            </div>
          </>
        )}
        <div className="actions">
          <Mascot size={90} onDark />
          <p className="t-body">{state.offsetMs === null ? "Synchronisation de l'horloge…" : "En attente du professeur…"}</p>
        </div>
      </div>
    </main>
  );
}

function TimerRing({ left, total }: { left: number; total: number }) {
  const ratio = total > 0 ? left / total : 0;
  const seconds = Math.ceil(left / 1000);
  return (
    <div className="timer-ring mt-16" style={{ background: `conic-gradient(var(--teal-600) 0 ${ratio * 100}%, var(--ink-100) ${ratio * 100}% 100%)` }} role="timer" aria-label={`${seconds} secondes restantes`}>
      <div>
        <div className="center">
          <b>{seconds}</b>
          <span className="t-cap muted">secondes</span>
        </div>
      </div>
    </div>
  );
}

function ChoiceTiles({ question, myChoice, state, onChoose, disabled }: { question: LiveQuestion; myChoice: string | null; state: LiveState; onChoose: (id: string) => void; disabled: boolean }) {
  const reveal = state.reveal;
  return (
    <div className="grid-2 mt-24">
      {question.choices.map((choice, i) => {
        const correct = reveal?.correctId === choice.id;
        const wrong = reveal !== null && reveal.myChoiceId === choice.id && !correct;
        return (
          <button
            key={choice.id}
            type="button"
            className={`tile live-choice a-${TILE_COLORS[i % TILE_COLORS.length] ?? "mint"}${correct ? " correct" : ""}${wrong ? " wrong" : ""}`}
            aria-pressed={myChoice === choice.id}
            disabled={disabled && myChoice !== choice.id}
            onClick={() => onChoose(choice.id)}
          >
            {choice.label}
            {correct && <span className="visually-hidden"> : bonne réponse</span>}
          </button>
        );
      })}
    </div>
  );
}

function TeamRoom({
  question,
  state,
  left,
  myChoice,
  onChoose,
  channelReact,
  onValidate,
  locked,
}: {
  question: LiveQuestion;
  state: LiveState;
  left: number;
  myChoice: string | null;
  onChoose: (id: string) => void;
  channelReact: (text: string) => void;
  onValidate: (choiceId: string) => void;
  locked: boolean;
}) {
  const team = state.team;
  if (!team) return null;
  const votes = team.proposals.reduce((s, p) => s + p.voters.length, 0);
  const top = team.proposals[0]?.choiceId ?? myChoice;
  const label = (id: string) => question.choices.find((c) => c.id === id)?.label ?? "";
  const seconds = Math.ceil(left / 1000);
  const mates = state.lobby?.players ?? [];

  return (
    <>
      <div className="row between mt-8">
        <div>
          <div className="t-cap muted">Équipe</div>
          <h1 className="t-h1">{team.team}</h1>
        </div>
        <div className="avatar-stack row">
          {mates.map((p, i) => (
            <span key={i} className={`avatar sm a-${p.color}`} style={{ boxShadow: "0 0 0 2px #fff" }}>
              {p.initial}
            </span>
          ))}
        </div>
      </div>
      <div className="tile a-mint row between mt-12">
        <span className="t-label">{question.prompt}</span>
        <span className="row gap-4 t-label teal" role="timer" aria-label={`${seconds} secondes restantes`}>
          <Icon name="clock" size="sm" />
          0:{String(seconds).padStart(2, "0")}
        </span>
      </div>
      {question.sequence && (
        <Button variant="soft" block icon="play" className="mt-12" onClick={() => question.sequence && audio.playSequence(question.sequence, 800)}>
          Écouter
        </Button>
      )}

      <h2 className="t-h2 mt-16">Nos propositions</h2>
      <div className="col gap-12 mt-12">
        {team.proposals.length === 0 && <p className="t-cap muted">Personne n'a encore proposé. Lance-toi !</p>}
        {team.proposals.map((p) => {
          const isCorrect = state.reveal?.correctId === p.choiceId;
          return (
            <div key={p.choiceId} className="card" style={{ padding: "12px 14px", outline: isCorrect ? "3px solid var(--success)" : undefined }}>
              <div className="row between">
                <span className="t-label">{label(p.choiceId)}</span>
                <span className="t-cap muted">
                  {p.voters.length} vote{p.voters.length > 1 ? "s" : ""}
                </span>
              </div>
              <ProgressBar value={votes ? p.voters.length / votes : 0} wide className="mt-8" label={`Votes pour ${label(p.choiceId)}`} />
              <div className="avatar-stack row mt-8">
                {p.voters.map((v) => (
                  <span key={v} className="avatar xs a-mint">
                    {v}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="t-h2 mt-16">Ma proposition</h2>
      <div className="chips mt-8" role="group" aria-label="Proposer une réponse">
        {question.choices.map((c) => (
          <button key={c.id} type="button" className="chip" aria-pressed={myChoice === c.id} disabled={locked || team.locked} onClick={() => onChoose(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="chips mt-16" role="group" aria-label="Réactions">
        {REACTIONS.map((r) => (
          <button key={r} type="button" className="chip soft" disabled={locked} onClick={() => channelReact(r)}>
            {r}
          </button>
        ))}
      </div>
      {team.reactions.length > 0 && (
        <ul className="col gap-4 mt-12" style={{ listStyle: "none" }} aria-live="polite">
          {team.reactions.slice(-3).map((r, i) => (
            <li key={i} className="t-cap muted">
              <b>{r.from}</b> : {r.text}
            </li>
          ))}
        </ul>
      )}

      <div className="actions stretch">
        {state.reveal ? (
          <p className="t-label center">{state.reveal.explanation}</p>
        ) : team.locked ? (
          <p className="t-cap muted center">Réponse de l'équipe validée · attends la correction</p>
        ) : team.captain ? (
          <>
            <div className="row gap-8 t-cap muted" style={{ justifyContent: "center" }}>
              <Icon name="crown" size="sm" style={{ color: "var(--star)" }} />
              Tu es capitaine pour cette question
            </div>
            <Button block disabled={!top || locked} onClick={() => top && onValidate(top)}>
              Valider pour l'équipe{top ? ` : ${label(top)}` : ""}
            </Button>
          </>
        ) : (
          <p className="t-cap muted center">Le capitaine valide la réponse de l'équipe.</p>
        )}
      </div>
    </>
  );
}
