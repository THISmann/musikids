import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { LiveStudent } from "../../../services/api/contracts/quiz";
import { audio } from "../../../services/audio/audio";
import { useQuery } from "../../../services/useApi";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, Card, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { asTone } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";
import { openProjection, questionCount } from "./quizUi";
import { useLive } from "./useLive";

function PresenceRow({ student }: { student: LiveStudent }) {
  const off = student.presence === "absent" || student.presence === "disconnected";
  const status =
    student.presence === "ready"
      ? { text: "● Prêt", color: "var(--success)" }
      : student.presence === "loading"
        ? { text: `● Chargement ${String(Math.round(student.loading))} %`, color: "var(--warning)" }
        : student.presence === "disconnected"
          ? { text: "● Déconnecté", color: "#9AA5A5" }
          : { text: "● Absent", color: "#9AA5A5" };
  return (
    <div className={`presence ${off ? "off" : ""}`}>
      <Avatar name={student.firstName} tone={asTone(student.tone)} size={30} />
      <div className="grow min0">
        <b className="fw5 t13" style={{ display: "block" }}>
          {student.firstName}
        </b>
        <span className="t11" style={{ color: status.color }}>
          {status.text}
        </span>
      </div>
    </div>
  );
}

/** 9.5 Salle d'attente : présence, préchargement, équipes, synchronisation. */
export default function LobbyPage() {
  const { quizId = "" } = useParams();
  const navigate = useNavigate();
  const quiz = useQuery("teacher.quiz", { quizId });
  const cls = useQuery("teacher.class", quiz.data ? { classId: quiz.data.classId } : null);
  const { state, send } = useLive(quizId);

  const phase = state?.phase;
  useEffect(() => {
    if (phase && phase !== "lobby") void navigate(`/prof/quiz/${quizId}/direct`, { replace: true });
  }, [phase, navigate, quizId]);

  if (!quiz.data || !state) return <Page title="Salle d'attente"><PageSkeleton /></Page>;
  const q = quiz.data;
  const ready = state.students.filter((s) => s.presence === "ready").length;
  const total = questionCount(q);

  return (
    <Page
      title="Salle d'attente"
      crumb={<Crumbs items={[{ label: "Quiz", to: "/prof/quiz" }, { label: `${q.title} · ${q.className}`, to: `/prof/quiz/${quizId}` }]} />}
      actions={
        <>
          <button type="button" className="wbtn sec" onClick={() => openProjection(quizId)}>
            <Icon name="expand" size={16} />
            Mode projection
          </button>
          <button type="button" className="wbtn pri lg" onClick={() => {
              void audio.unlock();
              send("start");
            }}
            disabled={ready === 0}
          >
            <Icon name="play" size={16} />
            Lancer le quiz
          </button>
        </>
      }
    >
      <div className="split" style={{ gridTemplateColumns: "1fr 340px", alignItems: "start" }}>
        <div className="col gap-16 min0">
          <div className="row between wrap gap-12">
            <div className="row gap-12 wrap">
              <span className="badge-live">Salle ouverte</span>
              <span className="t13 muted">Les élèves voient la bannière « Quiz en cours · Rejoindre » dans l'application.</span>
            </div>
            <b className="fw6" aria-live="polite">
              {ready} / {state.students.length} connectés
            </b>
          </div>
          {state.teams.length > 0 ? (
            <div className="lobby-teams">
              {state.teams.map((t) => (
                <div key={t.id} className="wcard col gap-8" style={{ padding: 14, borderTop: `4px solid ${t.color}` }}>
                  <b className="fw6 t13">{t.name}</b>
                  {state.students
                    .filter((s) => s.teamId === t.id)
                    .map((s) => (
                      <PresenceRow key={s.id} student={s} />
                    ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="lobby-teams">
              {state.students.map((s) => (
                <PresenceRow key={s.id} student={s} />
              ))}
            </div>
          )}
          <Note tone="sand" icon="info">
            Un élève est marqué « prêt » quand les sons et les images des {total} questions sont téléchargés sur son appareil. Un élève qui arrive en retard
            rejoint la question en cours avec le temps restant réel.
          </Note>
        </div>
        <div className="col gap-16">
          {q.settings.mode === "team" && (
            <Card
              title="Équipes"
              actions={
                <Link to={`/prof/classes/${q.classId}/equipes`} className="wbtn ghost sm">
                  <Icon name="shuffle" size={16} />
                  Répartir autrement
                </Link>
              }
            >
              <div className="col gap-8 t13">
                {(
                  [
                    ["permanent", "Équipes permanentes", "Définies dans la classe"],
                    ["auto", "Automatique", "Équilibrée selon le niveau"],
                    ["manual", "Manuelle", "Glisser les élèves"],
                  ] as const
                ).map(([value, title, detail]) => (
                  <div key={value} className={`opt compact ${q.settings.teams === value ? "on" : ""}`} aria-current={q.settings.teams === value ? "true" : undefined}>
                    <span className="radio" style={q.settings.teams === value ? { borderColor: "var(--teal-600)", background: "radial-gradient(circle, var(--teal-600) 0 4.5px, #fff 5px)" } : undefined} />
                    <div>
                      <b>{title}</b>
                      <span>{detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <Card title="Contrôles">
            <div className="col gap-12 t13">
              <div className="row between">
                <span>Synchronisation des horloges</span>
                <Tag tone={state.clockSpreadMs <= 100 ? "ok" : "warn"}>Écart max {state.clockSpreadMs} ms</Tag>
              </div>
              {q.settings.mode === "team" && (
                <div className="row between">
                  <span>Salons d'équipe</span>
                  <Tag tone="info">{cls.data?.chatMode === "text" ? "Messages modérés" : "Réactions prédéfinies"}</Tag>
                </div>
              )}
              <div className="row between">
                <span>Compte à rebours</span>
                <span className="muted">3-2-1 pour tous</span>
              </div>
              <div className="row between">
                <span>Sons</span>
                <span className="muted">{q.settings.sound === "devices" ? "Sur chaque téléphone" : "Sur l'écran du prof"}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}
