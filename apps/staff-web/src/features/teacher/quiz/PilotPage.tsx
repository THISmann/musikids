import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { LiveQuestion, LiveState, LiveStudent } from "../../../services/api/contracts/quiz";
import { useQuery } from "../../../services/useApi";
import { confirmAction } from "../../../ui/components/feedback";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, Card, Empty, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { asTone, plural } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";
import { QuestionMedia, TimerDisc } from "./LiveWidgets";
import { CHOICE_COLORS, openProjection } from "./quizUi";
import { useLive, useRemaining } from "./useLive";

function studentLine(s: LiveStudent, revealed: boolean) {
  if (s.presence === "absent") return { text: "Absent", dot: "#9AA5A5" };
  if (s.presence === "disconnected") return { text: "Déconnecté · reconnexion auto", dot: "#9AA5A5" };
  if (s.presence === "loading") return { text: `Chargement ${String(Math.round(s.loading))} %`, dot: "var(--warning)" };
  if (s.answer) return { text: `${s.answer.label} · ${(s.answer.ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`, dot: revealed ? (s.answer.correct ? "var(--success)" : "var(--error)") : "var(--success)" };
  return { text: revealed ? "Pas de réponse" : "Réfléchit…", dot: "var(--success)" };
}

/** 9.6 Pilotage en direct : timer synchronisé, réponses, commandes. */
export default function PilotPage() {
  const { quizId = "" } = useParams();
  const navigate = useNavigate();
  const quiz = useQuery("teacher.quiz", { quizId });
  const { state, offsetMs, send } = useLive(quizId);
  const remaining = useRemaining(state, offsetMs);
  const [tab, setTab] = useState<"students" | "teams">("students");

  const phase = state?.phase;
  useEffect(() => {
    if (phase === "lobby") void navigate(`/prof/quiz/${quizId}/attente`, { replace: true });
  }, [phase, navigate, quizId]);

  if (!state || !quiz.data) return <Page title="Quiz en direct"><PageSkeleton /></Page>;
  const q = quiz.data;
  const question = state.question;
  const revealed = state.phase === "reveal" || state.phase === "finished";
  const present = state.students.filter((s) => s.presence === "ready");
  const answered = state.students.filter((s) => s.answer).length;

  async function end() {
    if (await confirmAction({ title: "Terminer le quiz ?", message: "Les questions restantes ne seront pas posées. Les scores sont conservés.", confirmLabel: "Terminer", danger: true })) send("end");
  }

  const title =
    state.phase === "finished" ? "Quiz terminé" : state.phase === "countdown" ? "Prêts ?" : question ? `Question ${String(question.index + 1)} sur ${String(question.total)}` : "Quiz en direct";

  return (
    <Page
      title={title}
      crumb={
        <span className="row gap-8 wrap">
          <Link to="/prof/quiz">Quiz</Link> · {q.title} · {q.className} ·{" "}
          {state.phase === "finished" ? <Tag tone="ok">Terminé</Tag> : <span className="badge-live">En direct</span>}
        </span>
      }
      actions={
        state.phase !== "finished" ? (
          <>
            <button type="button" className="wbtn sec" onClick={() => openProjection(quizId)}>
              <Icon name="expand" size={16} />
              Mode projection
            </button>
            <button type="button" className="wbtn danger" onClick={() => void end()}>
              <Icon name="stop" size={16} />
              Terminer
            </button>
          </>
        ) : (
          <Link to="/prof/quiz" className="wbtn pri">
            Retour aux quiz
          </Link>
        )
      }
    >
      {state.phase === "finished" ? (
        <FinalRanking state={state} classId={q.classId} />
      ) : (
        <div className="split" style={{ gridTemplateColumns: "1fr 330px", alignItems: "start" }}>
          <div className="col gap-16 min0">
            {state.phase === "countdown" && (
              <Card>
                <div className="row gap-24" style={{ justifyContent: "center", padding: 24 }}>
                  <TimerDisc remaining={remaining} total={3000} />
                  <div className="t14 muted">Compte à rebours 3-2-1 sur tous les appareils…</div>
                </div>
              </Card>
            )}
            {question && (
              <>
                <Card>
                  <div className="row wrap" style={{ gap: 24 }}>
                    <TimerDisc remaining={remaining} total={question.seconds * 1000} />
                    <div className="grow min0">
                      <div className="t12 muted">
                        {question.kindLabel} · {question.points} pts{q.settings.speedBonus ? " + bonus de rapidité" : ""}
                      </div>
                      <div className="h-question mt-8">{question.prompt}</div>
                      <div className="row gap-8 mt-12 wrap">
                        <Tag tone="info">Timer synchronisé · heure serveur</Tag>
                        {state.endsAt !== null && <Tag tone="grey">Fin à {new Date(state.endsAt - offsetMs).toLocaleTimeString("fr-FR")}</Tag>}
                        {state.phase === "paused" && <Tag tone="warn" icon="pause">En pause</Tag>}
                        {revealed && <Tag tone="ok" icon="eye">Correction affichée</Tag>}
                      </div>
                    </div>
                    <QuestionMedia question={question} />
                  </div>
                </Card>
                <AnswersCard question={question} students={state.students} answered={answered} present={present.length} />
                <div className="wcard row gap-12 wrap" style={{ padding: "12px 16px" }}>
                  {state.phase === "paused" ? (
                    <button type="button" className="wbtn sec" onClick={() => send("resume")}>
                      <Icon name="play" size={16} />
                      Reprendre
                    </button>
                  ) : (
                    <button type="button" className="wbtn sec" onClick={() => send("pause")} disabled={state.phase !== "question"}>
                      <Icon name="pause" size={16} />
                      Pause
                    </button>
                  )}
                  <button type="button" className="wbtn soft" onClick={() => send("reveal")} disabled={revealed}>
                    <Icon name="eye" size={16} />
                    Afficher la correction
                  </button>
                  <button type="button" className="wbtn sec" onClick={() => send("skip")} disabled={revealed}>
                    <Icon name="skip" size={16} />
                    Passer
                  </button>
                  <span className="grow" />
                  <button type="button" className="wbtn pri" onClick={() => send("next")} disabled={!revealed}>
                    <Icon name="chev" size={16} />
                    {question.index + 1 >= question.total ? "Voir le classement" : "Question suivante"}
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="wcard col gap-8" style={{ padding: 14 }}>
            {state.teams.length > 0 && (
              <div className="wtabs" role="tablist" aria-label="Suivi">
                <button type="button" role="tab" aria-selected={tab === "students"} onClick={() => setTab("students")}>
                  Élèves
                </button>
                <button type="button" role="tab" aria-selected={tab === "teams"} onClick={() => setTab("teams")}>
                  Salons d'équipe
                </button>
              </div>
            )}
            {tab === "students" || state.teams.length === 0 ? (
              <>
                <div className="row gap-12 t11 muted wrap" style={{ padding: "6px 2px" }}>
                  <span style={{ color: "var(--success)" }}>● connecté</span>
                  <span style={{ color: "#9AA5A5" }}>● déconnecté</span>
                  <span>✔ a répondu</span>
                </div>
                <ul className="col" style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 520, overflowY: "auto" }}>
                  {state.students.map((s) => {
                    const line = studentLine(s, revealed);
                    const off = s.presence !== "ready";
                    return (
                      <li key={s.id} className="row gap-8" style={{ padding: "5px 4px", opacity: off ? 0.55 : 1 }}>
                        <Avatar name={s.firstName} tone={asTone(s.tone)} size={28} />
                        <div className="grow min0">
                          <b className="fw5 t13" style={{ display: "block" }}>
                            {s.firstName}
                          </b>
                          <span className="t11 muted">{line.text}</span>
                        </div>
                        {s.answer ? (
                          <Icon name={revealed && !s.answer.correct ? "close" : "check"} size={16} style={{ color: revealed && !s.answer.correct ? "var(--error)" : "var(--success)" }} label={revealed ? (s.answer.correct ? "Juste" : "Faux") : "A répondu"} />
                        ) : (
                          <span style={{ width: 8, height: 8, borderRadius: "50%", background: line.dot }} />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <div className="col gap-12">
                {state.teams.map((t) => (
                  <div key={t.id} className="col gap-4" style={{ borderLeft: `4px solid ${t.color}`, paddingLeft: 10 }}>
                    <div className="row between">
                      <b className="fw6 t13">{t.name}</b>
                      <Tag tone={t.status === "validated" ? "ok" : t.status === "vote" ? "warn" : "grey"}>
                        {t.status === "validated" ? "✔ Validé" : t.status === "vote" ? "Vote en cours" : t.status === "proposals" ? plural(t.proposals, "proposition") : "Réfléchit"}
                      </Tag>
                    </div>
                    {t.feed.slice(-4).map((m, i) => (
                      <span key={i} className="t11 muted">
                        <b className="fw5">{m.author}</b> : {m.text}
                      </span>
                    ))}
                    {t.feed.length === 0 && <span className="t11 muted2">Pas encore de message</span>}
                  </div>
                ))}
                <Note tone="mint" icon="shield">
                  Les salons sont modérés : seuls les messages autorisés par les réglages de la classe sont visibles des élèves.
                </Note>
              </div>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}

function AnswersCard({ question, students, answered, present }: { question: LiveQuestion; students: LiveStudent[]; answered: number; present: number }) {
  const counts = question.choices.map((c) => ({ ...c, n: students.filter((s) => s.answer?.label === c.label).length }));
  const max = Math.max(1, answered);
  const wrong = counts.filter((c) => !c.correct).sort((a, b) => b.n - a.n)[0];
  return (
    <Card title="Réponses en direct" actions={<b className="fw6" aria-live="polite">{answered} / {present} ont répondu</b>}>
      <div className="grid2" style={{ gap: "18px 28px" }}>
        {counts.map((c, i) => (
          <div key={c.id} className="col gap-8">
            <div className="row between t13">
              <span className="row gap-8">
                {c.correct && <Icon name="check" size={16} style={{ color: "var(--success)" }} label="Bonne réponse" />}
                {c.label}
              </span>
              <b className="fw5">{c.n}</b>
            </div>
            <span className="bar fluid" style={{ height: 14, borderRadius: 7 }} role="meter" aria-valuenow={c.n} aria-valuemin={0} aria-valuemax={max} aria-label={c.label}>
              <i style={{ width: `${String((c.n / max) * 100)}%`, background: c.correct ? "var(--teal-600)" : (CHOICE_COLORS[i] ?? "#F2B8B8"), borderRadius: 7 }} />
            </span>
          </div>
        ))}
      </div>
      {wrong && wrong.n >= 2 && (
        <div className="mt-16">
          <Note tone="sand" icon="info">
            {wrong.n} élèves répondent « {wrong.label} ». {question.hint}
          </Note>
        </div>
      )}
    </Card>
  );
}

function FinalRanking({ state, classId }: { state: LiveState; classId: string }) {
  const ranked = [...state.students].filter((s) => s.presence !== "absent").sort((a, b) => b.score - a.score);
  const teams = [...state.teams].sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return <Empty icon="bolt" title="Aucun élève n'a participé" />;
  return (
    <div className="split" style={{ gridTemplateColumns: "1fr 1fr", alignItems: "start" }}>
      <Card title="Classement des élèves">
        <ol className="col gap-8" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {ranked.map((s, i) => (
            <li key={s.id} className="row gap-12">
              <span className="fw6 t13" style={{ width: 22, color: i < 3 ? "var(--crown)" : "var(--ink-600)" }}>
                {i + 1}
              </span>
              <Avatar name={s.firstName} tone={asTone(s.tone)} size={30} crown={i === 0} />
              <b className="fw5 t13 grow">{s.firstName}</b>
              <span className="t13 fw6">{s.score} pts</span>
            </li>
          ))}
        </ol>
      </Card>
      <div className="col gap-16">
        {teams.length > 0 && (
          <Card title="Équipes">
            {teams.map((t, i) => (
              <div key={t.id} className="list-row">
                <span className="fw6" style={{ width: 22 }}>
                  {i + 1}
                </span>
                <span className="dot" style={{ background: t.color }} />
                <b className="fw5 grow">{t.name}</b>
                <span className="fw6">{t.score} pts</span>
              </div>
            ))}
          </Card>
        )}
        <Note tone="mint" icon="chart">
          Les réponses sont ajoutées aux statistiques de la classe : les questions les plus ratées apparaissent dans « Questions échouées ».
        </Note>
        <Link to={`/prof/statistiques?classe=${classId}`} className="wbtn sec" style={{ alignSelf: "flex-start" }}>
          <Icon name="chart" size={16} />
          Voir les statistiques de la classe
        </Link>
      </div>
    </div>
  );
}
