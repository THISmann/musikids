import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { env } from "../../../config/env";
import { useQuery } from "../../../services/useApi";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, Card, ErrorState, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { plural } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";

/** 8.4 Suivi d'une feuille de route (lecture seule) pour une classe. */
export default function RoadmapTrackingPage() {
  const { roadmapId = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const classes = useQuery("teacher.classes", {});
  const classId = params.get("classe") ?? classes.data?.find((c) => c.roadmapId === roadmapId)?.id ?? "";
  const highlighted = params.get("eleve");
  const tracking = useQuery("teacher.roadmap", classId ? { roadmapId, classId } : null);
  const [picked, setPicked] = useState<number | null>(null);

  if (tracking.error) return <Page title="Feuille de route"><ErrorState message="Feuille de route introuvable pour cette classe." onRetry={() => void tracking.reload()} /></Page>;
  if (!tracking.data) return <Page title="Feuille de route"><PageSkeleton /></Page>;
  const t = tracking.data;

  const occupied = t.positions.filter((p) => p.students.length > 0);
  const minStep = occupied[0]?.step ?? 1;
  const highlightedStep = highlighted ? t.positions.find((p) => p.students.some((s) => s.id === highlighted))?.step : undefined;
  const crowded = [...occupied].sort((a, b) => b.students.length - a.students.length)[0]?.step ?? 1;
  const selected = picked ?? highlightedStep ?? crowded;
  const detail = t.details.find((d) => d.step === selected);
  const stepInfo = t.roadmap.steps.find((s) => s.n === selected);
  const atSelected = t.positions.find((p) => p.step === selected)?.students ?? [];
  const firstShown = Math.max(1, minStep - 1);
  const lastShown = Math.min(t.roadmap.steps.length, (occupied.at(-1)?.step ?? 1) + 2);
  const shown = t.roadmap.steps.filter((s) => s.n >= firstShown && s.n <= lastShown);

  function subtitle(n: number): string | null {
    const here = t.positions.find((p) => p.step === n)?.students ?? [];
    if (n === selected && detail) return `Quiz réussi au 1ᵉʳ essai : ${String(detail.firstTryRate)} %`;
    if (here.length === 0 && n < minStep) return "Réussie par toute la classe";
    const stuck = here.filter((s) => s.days >= 7).sort((a, b) => b.days - a.days)[0];
    if (stuck) return `${stuck.firstName} bloque ici depuis ${plural(stuck.days, "jour")}`;
    return null;
  }

  return (
    <Page
      title={t.roadmap.name}
      crumb={<Crumbs items={[{ label: "Catalogue", to: "/prof/catalogue" }, { label: "Feuilles de route" }]} />}
      actions={
        <>
          <InlineSelect
            label="Classe"
            width={220}
            value={classId}
            onChange={(id) => {
              const c = classes.data?.find((x) => x.id === id);
              if (c) {
                setPicked(null);
                void navigate(`/prof/feuilles-de-route/${c.roadmapId}?classe=${c.id}`, { replace: true });
              }
            }}
            options={(classes.data ?? []).map((c) => ({ value: c.id, label: `Classe : ${c.name}` }))}
          />
          <a className="wbtn sec" href={env.studentAppUrl} target="_blank" rel="noopener noreferrer">
            <Icon name="eye" size={16} />
            Voir comme un élève
          </a>
        </>
      }
    >
      <Note tone="sand" icon="lock">
        Feuille de route éditée par l'administrateur : vous ne pouvez pas changer l'ordre des étapes ni la règle de passage (
        <b>
          {t.roadmap.passScore}/{t.roadmap.quizLength} au quiz d'étape
        </b>
        ). Vous voyez où en sont vos élèves pour leur donner des exercices adaptés.
      </Note>
      <div className="split" style={{ gridTemplateColumns: "1fr 360px", alignItems: "start" }}>
        <Card
          title="Où en sont mes élèves"
          subtitle="Lecture du bas vers le haut, comme dans l'application"
          actions={
            <>
              <Tag tone="grey">{plural(t.roadmap.steps.length, "étape")}</Tag>
              <Tag tone="ok">Publiée · v{t.roadmap.version}</Tag>
            </>
          }
        >
          <ol className="col" style={{ gap: 4, flexDirection: "column-reverse", position: "relative", listStyle: "none", padding: 0, margin: 0 }}>
            <span aria-hidden="true" style={{ position: "absolute", left: 20, top: 10, bottom: 10, width: 2, background: "var(--ink-300)" }} />
            {shown.map((s) => {
              const here = t.positions.find((p) => p.step === s.n)?.students ?? [];
              const sub = subtitle(s.n);
              const state = s.n === selected ? "current" : s.n < selected ? "done" : "todo";
              return (
                <li key={s.n}>
                  <button type="button" className="row gap-16 w-full" style={{ minHeight: 48, textAlign: "left", position: "relative" }} aria-pressed={s.n === selected} onClick={() => setPicked(s.n)}>
                    <span
                      className="fw6"
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: "50%",
                        display: "grid",
                        placeItems: "center",
                        flex: "none",
                        background: state === "done" ? "var(--teal-600)" : state === "current" ? "#fff" : "var(--ink-100)",
                        color: state === "done" ? "#fff" : state === "current" ? "var(--teal-700)" : "#9AA5A5",
                        border: state === "current" ? "2.5px solid var(--teal-600)" : undefined,
                      }}
                    >
                      {s.n}
                    </span>
                    <div style={{ width: 250, minWidth: 0 }}>
                      <b className="fw5 t13">{s.title}</b>
                      {sub && <div className="t11 muted">{sub}</div>}
                    </div>
                    {here.length > 0 && (
                      <div className="row">
                        {here.slice(0, 7).map((st, i) => (
                          <span
                            key={st.id}
                            title={`${st.firstName} · ${st.days === 0 ? "actif aujourd'hui" : `il y a ${plural(st.days, "jour")}`}`}
                            style={{
                              marginLeft: i === 0 ? 0 : -8,
                              border: `2px solid ${st.id === highlighted ? "var(--teal-600)" : "#fff"}`,
                              borderRadius: "50%",
                              display: "inline-flex",
                            }}
                          >
                            <Avatar name={st.firstName} tone={st.tone} size={28} />
                          </span>
                        ))}
                        <span className="t12 muted" style={{ marginLeft: 8 }}>
                          {plural(here.length, "élève")}
                        </span>
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </Card>

        <div className="col gap-16">
          {detail && stepInfo && (
            <Card
              title={`Étape ${String(selected)} · ${stepInfo.title}`}
              actions={<Tag tone="info">{plural(atSelected.length, "élève")}</Tag>}
            >
              <div className="t12 muted" style={{ lineHeight: 1.5 }}>
                Cours : {detail.course}. Quiz : {t.roadmap.quizLength} questions tirées dans la banque de l'étape.
              </div>
              <div className="row gap-16 mt-16 wrap">
                <div className="col">
                  <b className="fw6" style={{ fontSize: 22 }}>
                    {detail.firstTryRate} %
                  </b>
                  <span className="t11 muted">réussite au 1ᵉʳ essai</span>
                </div>
                <div className="col">
                  <b className="fw6" style={{ fontSize: 22 }}>
                    {detail.avgAttempts.toLocaleString("fr-FR")}
                  </b>
                  <span className="t11 muted">essais en moyenne</span>
                </div>
                <div className="col" title={detail.worstQuestion}>
                  <b className="fw6" style={{ fontSize: 22, color: "var(--error)" }}>
                    {detail.worstQuestion.split(" ")[0]}
                  </b>
                  <span className="t11 muted">question la plus ratée</span>
                </div>
              </div>
              {detail.worstQuestion.includes("·") && <div className="t11 muted mt-8">{detail.worstQuestion}</div>}
            </Card>
          )}
          {detail && (
            <Card title="Exercices conseillés pour cette étape" subtitle="Sélectionnés par l'administrateur pour cette étape">
              {detail.recommended.map((r) => (
                <div key={r.categoryId} className="list-row">
                  <div className="meta">
                    <b>{r.title}</b>
                    <span>{r.subtitle}</span>
                  </div>
                  <Link to={`/prof/donner?categorie=${r.categoryId}&classe=${classId}`} className="wbtn soft sm">
                    Donner
                  </Link>
                </div>
              ))}
              {detail.recommended.length === 0 && <span className="t12 muted">Aucun exercice conseillé pour cette étape.</span>}
            </Card>
          )}
        </div>
      </div>
    </Page>
  );
}
