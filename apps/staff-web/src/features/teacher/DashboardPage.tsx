import { Link, useNavigate } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { callApi, useQuery } from "../../services/useApi";
import { AsyncButton, toast } from "../../ui/components/feedback";
import { Icon } from "../../ui/components/Icon";
import { Menu } from "../../ui/components/Menu";
import { Avatar, Bar, Card, Empty, ErrorState, Kpi, PageSkeleton, Tag } from "../../ui/components/primitives";
import { CLASS_HEX, fmt, scoreTone } from "../../ui/format";
import { Page } from "../../ui/layout/StaffShell";
import { StudentSearch } from "./StudentSearch";

/** 7.2 Tableau de bord : corrections, échéances, élèves inactifs, prochain quiz. */
export default function DashboardPage() {
  const user = useSession((s) => s.user);
  const { data, error, reload } = useQuery("teacher.dashboard", {});
  const navigate = useNavigate();

  const actions = (
    <>
      <StudentSearch />
      <Menu
        label="Notifications"
        triggerClassName="ibtn bd"
        trigger={
          <>
            <Icon name="bell" size={18} />
            {data && data.kpis.pendingCorrections + data.kpis.inactiveCount > 0 && <i className="pip" />}
          </>
        }
        entries={
          data
            ? [
                { label: `${String(data.kpis.pendingCorrections)} correction(s) en attente`, icon: "check-sq", onSelect: () => void navigate("/prof/corrections") },
                { label: `${String(data.kpis.inactiveCount)} élève(s) inactif(s)`, icon: "alert", onSelect: () => document.getElementById("inactive")?.scrollIntoView({ behavior: "smooth" }) },
                ...(data.kpis.nextQuiz
                  ? [{ label: `Quiz ${data.kpis.nextQuiz.label} · ${data.kpis.nextQuiz.className}`, icon: "bolt" as const, onSelect: () => void navigate(`/prof/quiz/${data.kpis.nextQuiz?.quizId ?? ""}`) }]
                  : []),
              ]
            : [{ kind: "note", text: "Chargement…" }]
        }
      />
    </>
  );

  return (
    <Page title={`Bonjour ${user?.displayName ?? ""}`} crumb={data ? fmt.longDay(data.today) : "\u00a0"} actions={actions}>
      {error ? <ErrorState message="Impossible de charger le tableau de bord." onRetry={() => void reload()} /> : null}
      {!data && !error && <PageSkeleton />}
      {data && (
        <>
          <div className="kpis">
            <Link to="/prof/corrections" className="kpi" style={{ background: "var(--peach-200)" }}>
              <div className="k-ic">
                <Icon name="check-sq" size={19} />
              </div>
              <div className="col">
                <b>{data.kpis.pendingCorrections}</b>
                <span>corrections en attente</span>
                <span className="t11 muted2">dont {data.kpis.audioCorrections} enregistrements audio</span>
              </div>
            </Link>
            <Link to="/prof/devoirs" className="kpi" style={{ background: "var(--sand-200)" }}>
              <div className="k-ic">
                <Icon name="calendar" size={19} />
              </div>
              <div className="col">
                <b>{data.kpis.dueThisWeek}</b>
                <span>devoirs à rendre cette semaine</span>
                {data.kpis.nextDueLabel && <span className="t11 muted2">le plus proche : {data.kpis.nextDueLabel}</span>}
              </div>
            </Link>
            <Kpi
              icon="alert"
              background="var(--pink-200)"
              value={data.kpis.inactiveCount}
              label="élèves inactifs depuis 7 jours"
              detail={data.kpis.inactiveNames.join(", ") || "Personne, bravo !"}
            />
            {data.kpis.nextQuiz ? (
              <Link to={`/prof/quiz/${data.kpis.nextQuiz.quizId}`} className="kpi" style={{ background: "var(--mint-200)" }}>
                <div className="k-ic">
                  <Icon name="bolt" size={19} />
                </div>
                <div className="col">
                  <b>{data.kpis.nextQuiz.label}</b>
                  <span>prochain quiz en direct</span>
                  <span className="t11 muted2">
                    {data.kpis.nextQuiz.title} · {data.kpis.nextQuiz.className}
                  </span>
                </div>
              </Link>
            ) : (
              <Kpi icon="bolt" background="var(--mint-200)" value="—" label="aucun quiz programmé" />
            )}
          </div>

          <div className="split" style={{ gridTemplateColumns: "1.55fr 1fr" }}>
            <div className="col gap-16 min0">
              <Card title="Mes classes" actions={<Link to="/prof/classes" className="wbtn ghost">Toutes les classes</Link>}>
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Classe</th>
                        <th>Élèves</th>
                        <th>Taux de rendu</th>
                        <th>Score moyen</th>
                        <th>À retravailler</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.classes.map((c) => (
                        <tr key={c.id}>
                          <td className="nw">
                            <Link to={`/prof/classes/${c.id}`} className="who">
                              <span className="dot" style={{ background: CLASS_HEX[c.color] }} />
                              <b>{c.name}</b>
                            </Link>
                          </td>
                          <td>{c.studentCount}</td>
                          <td>
                            <div className="row gap-8">
                              <Bar value={c.submissionRate} width={56} tone={c.submissionRate < 70 ? "warn" : undefined} label={`Taux de rendu ${c.name}`} />
                              <span className="t12 muted nw">{fmt.percent(c.submissionRate)}</span>
                            </div>
                          </td>
                          <td>{fmt.percent(c.averageScore)}</td>
                          <td>{c.weakTopic ? <Tag tone={c.weakTopic.severity}>{c.weakTopic.label}</Tag> : <span className="muted2">—</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
              <Card title="Score moyen par notion · 30 jours" actions={<Tag tone="info">{data.topics.className}</Tag>} style={{ flex: 1 }}>
                <div className="col gap-12">
                  {data.topics.items.map((t) => (
                    <div key={t.label} className="row gap-12 t13">
                      <span style={{ width: 210, flex: "none" }} className="ell">
                        {t.label}
                      </span>
                      <Bar value={t.score} width="fluid" tone={scoreTone(t.score)} label={t.label} />
                      <b className="fw5" style={{ width: 44, textAlign: "right" }}>
                        {fmt.percent(t.score)}
                      </b>
                    </div>
                  ))}
                </div>
                <div className="row end mt-12">
                  <Link to="/prof/statistiques" className="link">
                    Voir les statistiques détaillées
                  </Link>
                </div>
              </Card>
            </div>

            <div className="col gap-16 min0">
              <Card title="À faire" actions={<Link to="/prof/corrections" className="link">Voir les {data.kpis.pendingCorrections}</Link>}>
                {data.todo.length === 0 ? (
                  <Empty icon="check" title="Tout est corrigé" />
                ) : (
                  data.todo.map((t) => (
                    <div key={t.correctionId} className="list-row">
                      <Avatar name={t.firstName} tone={t.tone} />
                      <div className="meta">
                        <b>{t.firstName}</b>
                        <span>{t.label}</span>
                      </div>
                      <Link to={`/prof/corrections/${t.correctionId}`} className="wbtn soft sm">
                        Corriger
                      </Link>
                    </div>
                  ))
                )}
              </Card>
              <Card title="Élèves inactifs depuis 7 jours" style={{ flex: 1 }}>
                <div id="inactive">
                  {data.inactive.length === 0 ? (
                    <Empty icon="heart" title="Tous vos élèves sont actifs" />
                  ) : (
                    data.inactive.map((s) => (
                      <div key={s.studentId} className="list-row">
                        <Avatar name={s.firstName} tone={s.tone} />
                        <div className="meta">
                          <b>{s.firstName}</b>
                          <span>
                            {s.className} · {s.days} jours
                          </span>
                        </div>
                        <AsyncButton
                          className="wbtn sm"
                          onClick={async () => {
                            await callApi("teacher.student.remind", { studentId: s.studentId });
                            toast.success(`Rappel envoyé à ${s.firstName} (notification et e-mail au parent)`);
                          }}
                        >
                          <Icon name="bell" size={16} />
                          Relancer
                        </AsyncButton>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
