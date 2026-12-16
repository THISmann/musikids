import { useEffect, useState } from "react";
import { useParams } from "react-router";
import type { LiveState } from "../../../services/api/contracts/quiz";
import { audio } from "../../../services/audio/audio";
import { useQuery } from "../../../services/useApi";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, Spinner } from "../../../ui/components/primitives";
import { asTone, plural } from "../../../ui/format";
import { QuestionMedia, TimerDisc } from "./LiveWidgets";
import { CHOICE_COLORS } from "./quizUi";
import { useLive, useRemaining } from "./useLive";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * 9.7 Mode projection : plein écran pour la classe, en lecture seule.
 * Ouvert dans une fenêtre à part ; il reçoit l'état diffusé par le serveur.
 */
export default function ProjectionPage() {
  const { quizId = "" } = useParams();
  const quiz = useQuery("teacher.quiz", { quizId });
  const { state, offsetMs } = useLive(quizId, "screen");
  const remaining = useRemaining(state, offsetMs);
  const [armed, setArmed] = useState(false);
  const teacherSound = quiz.data?.settings.sound === "teacher";

  const index = state?.phase === "question" ? state.question?.index : undefined;
  const groups = state?.question?.audio;
  const kind = state?.question?.kind;
  useEffect(() => {
    if (!armed || !teacherSound || index === undefined || !groups) return;
    void audio.playGroups(groups, kind === "clapback" ? 450 : 800);
  }, [armed, teacherSound, index, groups, kind]);

  async function arm() {
    await audio.unlock();
    setArmed(true);
    await document.documentElement.requestFullscreen().catch(() => undefined);
  }

  useEffect(() => {
    document.title = quiz.data ? `${quiz.data.title} · projection` : "Projection";
  }, [quiz.data]);

  useEffect(() => {
    window.opener = null;
  }, []);

  if (!state || !quiz.data) {
    return (
      <main className="projection" style={{ alignItems: "center", justifyContent: "center" }}>
        <Spinner />
        <p style={{ color: "#b9d9d4" }}>Connexion au quiz… Lancez ou ouvrez la salle depuis l'écran de pilotage.</p>
      </main>
    );
  }
  const q = quiz.data;
  const question = state.question;
  const revealed = state.phase === "reveal";
  const ready = state.students.filter((s) => s.presence === "ready");
  const answered = state.students.filter((s) => s.answer).length;

  return (
    <main className="projection" aria-live="polite">
      <header className="row between wrap gap-16">
        <div className="row gap-16 wrap">
          <span className="serif-title" style={{ fontSize: 24 }}>
            MusiKids
          </span>
          {state.phase === "finished" ? null : <span className="badge-live" style={{ color: "#FFB4A8" }}>En direct</span>}
          <span style={{ color: "#b9d9d4" }}>
            {q.title}
            {question ? ` · Question ${String(question.index + 1)} sur ${String(question.total)}` : ""}
            {q.settings.mode === "team" ? " · mode équipe" : ""}
          </span>
        </div>
        <div className="row gap-12">
          <span className="row gap-8" style={{ color: "#b9d9d4" }}>
            <Icon name="speaker" size={19} />
            {teacherSound ? "Son joué depuis cet ordinateur" : "Son joué sur chaque téléphone"}
          </span>
          {(state.phase === "question" || state.phase === "paused") && question && <TimerDisc remaining={remaining} total={question.seconds * 1000} size={76} dark />}
        </div>
      </header>

      {!armed && (
        <button type="button" className="wbtn pri lg" style={{ alignSelf: "center" }} onClick={() => void arm()}>
          <Icon name="expand" size={16} />
          Plein écran{teacherSound ? " et son" : ""}
        </button>
      )}

      {state.phase === "lobby" && (
        <section className="col gap-24" style={{ alignItems: "center", marginTop: 24 }}>
          <h1 className="serif-title" style={{ fontSize: 52, textAlign: "center" }}>
            Rejoignez le quiz !
          </h1>
          <p style={{ color: "#b9d9d4", fontSize: 20 }}>Ouvrez MusiKids : la bannière « Quiz en cours · Rejoindre » apparaît.</p>
          <div className="row gap-12 wrap" style={{ justifyContent: "center", maxWidth: 900 }}>
            {ready.map((s) => (
              <span key={s.id} className="row gap-8" style={{ padding: "8px 14px", borderRadius: 999, background: "rgba(255,255,255,.1)", fontSize: 18 }}>
                <Avatar name={s.firstName} tone={asTone(s.tone)} size={30} />
                {s.firstName}
              </span>
            ))}
          </div>
          <b style={{ fontSize: 22 }}>
            {ready.length} / {state.students.length} prêts
          </b>
        </section>
      )}

      {state.phase === "countdown" && (
        <section style={{ display: "grid", placeItems: "center", flex: 1 }}>
          <span className="serif-title" style={{ fontSize: 160 }} aria-label="Compte à rebours">
            {Math.max(1, Math.ceil(remaining / 1000))}
          </span>
        </section>
      )}

      {question && (state.phase === "question" || state.phase === "paused" || state.phase === "reveal") && (
        <>
          <section className="row wrap" style={{ gap: 40, alignItems: "center", marginTop: 10 }}>
            <QuestionMedia question={question} dark big />
            <div className="min0">
              <h1 className="serif-title" style={{ fontSize: "clamp(32px, 4.5vw, 52px)", lineHeight: 1.15 }}>
                {question.prompt}
              </h1>
              <p style={{ color: "#b9d9d4", fontSize: 18, marginTop: 12 }}>
                {state.phase === "paused" ? "Pause : on reprend dans un instant." : revealed ? question.hint : question.audio ? "Écoutez bien : le son est rejoué une fois." : `${String(question.points)} points`}
              </p>
            </div>
          </section>
          <section className="proj-choices">
            {question.choices.map((c, i) => (
              <div
                key={c.id}
                className="choice"
                style={{
                  background: CHOICE_COLORS[i] ?? "#9FD9D1",
                  opacity: revealed && !c.correct ? 0.35 : 1,
                  boxShadow: revealed && c.correct ? "0 0 0 5px #8FE0B5" : undefined,
                }}
              >
                <span className="letter">{LETTERS[i]}</span>
                <span className="grow">{c.label}</span>
                {revealed && c.correct && <Icon name="check" size={30} label="Bonne réponse" />}
              </div>
            ))}
          </section>
          <footer className="row gap-16 wrap" style={{ marginTop: "auto" }}>
            {state.teams.length > 0 ? (
              state.teams.map((t) => (
                <div key={t.id} className="row gap-12 grow" style={{ padding: "14px 18px", borderRadius: 16, background: "rgba(255,255,255,.08)", borderLeft: `5px solid ${t.color}` }}>
                  <span style={{ fontSize: 16, fontWeight: 500 }}>{t.name}</span>
                  <span className="grow" />
                  <span style={{ fontSize: 14, color: t.status === "validated" ? "#8FE0B5" : "#F2D58F" }}>
                    {t.status === "validated" ? "✔ Validé" : t.status === "vote" ? "Vote en cours" : t.status === "proposals" ? plural(t.proposals, "proposition") : "Réfléchit…"}
                  </span>
                </div>
              ))
            ) : (
              <span style={{ color: "#b9d9d4", fontSize: 18 }}>
                {answered} / {ready.length} ont répondu
              </span>
            )}
          </footer>
        </>
      )}

      {state.phase === "finished" && <Podium state={state} />}
    </main>
  );
}

function Podium({ state }: { state: LiveState }) {
  const teams = [...state.teams].sort((a, b) => b.score - a.score);
  const ranked = [...state.students].filter((s) => s.presence !== "absent").sort((a, b) => b.score - a.score);
  const top = teams.length ? teams.slice(0, 3).map((t) => ({ id: t.id, name: t.name, score: t.score })) : ranked.slice(0, 3).map((s) => ({ id: s.id, name: s.firstName, score: s.score }));
  const heights = [220, 160, 120];
  const order = [1, 0, 2];
  return (
    <section className="col gap-24" style={{ alignItems: "center", flex: 1, justifyContent: "center" }}>
      <h1 className="serif-title" style={{ fontSize: 52 }}>
        Bravo à tous !
      </h1>
      <div className="row" style={{ gap: 24, alignItems: "flex-end" }}>
        {order.map((rank) => {
          const p = top[rank];
          if (!p) return null;
          return (
            <div key={p.id} className="col gap-8" style={{ alignItems: "center" }}>
              <b style={{ fontSize: 24 }}>{p.name}</b>
              <span style={{ color: "#b9d9d4" }}>{p.score} pts</span>
              <div style={{ width: 160, height: heights[rank], borderRadius: "18px 18px 0 0", background: rank === 0 ? "#F2D58F" : rank === 1 ? "#9FD9D1" : "#F7C9A9", color: "var(--teal-900)", display: "grid", placeItems: "center", fontSize: 48, fontWeight: 700 }}>
                {rank + 1}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
