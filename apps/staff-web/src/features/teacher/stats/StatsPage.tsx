import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { SKILL_AXES, type ClassStats } from "../../../services/api/contracts/stats";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, Card, Empty, ErrorState, Kpi, PageSkeleton } from "../../../ui/components/primitives";
import { Radar } from "../../../ui/components/Radar";
import { downloadText, plural, toCsv } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

type Period = "month" | "term" | "year";
const PERIODS: { value: Period; label: string }[] = [
  { value: "month", label: "Ce mois-ci" },
  { value: "term", label: "Ce trimestre" },
  { value: "year", label: "Cette année" },
];

const decimal = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

function hoursMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${String(h)} h ${String(m).padStart(2, "0")}` : `${String(m)} min`;
}

/** 9.8 Statistiques de classe : notions, questions échouées, compétences, exports. */
export default function StatsPage() {
  const [params, setParams] = useSearchParams();
  const classes = useQuery("teacher.classes", {});
  const classId = params.get("classe") ?? classes.data?.[0]?.id ?? "";
  const [period, setPeriod] = useState<Period>("term");
  const stats = useQuery("teacher.stats", classId ? { classId, period } : null);
  const [studentIndex, setStudentIndex] = useState(0);
  const [failedIndex, setFailedIndex] = useState(0);

  function exportCsv(s: ClassStats) {
    const header = ["Élève", ...SKILL_AXES, "Minutes cette semaine", "Jours cette semaine", "Score moyen (%)"];
    const rows = s.students.map((st) => [st.firstName, ...st.skills.map((v) => Math.round(v)), st.weekMinutes, st.weekDays, Math.round(st.score)]);
    downloadText(`statistiques-${s.className}-${period}.csv`.replace(/\s+/g, "-").toLowerCase(), toCsv([header, ...rows]));
  }

  const actions = (
    <>
      <InlineSelect label="Classe" width={190} value={classId} onChange={(v) => setParams({ classe: v }, { replace: true })} options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      <InlineSelect label="Période" width={160} value={period} onChange={setPeriod} options={PERIODS} />
      <button type="button" className="wbtn sec" onClick={() => stats.data && exportCsv(stats.data)} disabled={!stats.data}>
        <Icon name="download" size={16} />
        Export CSV
      </button>
      <button type="button" className="wbtn pri" onClick={() => window.print()} disabled={!stats.data}>
        <Icon name="file" size={16} />
        Bulletin PDF
      </button>
    </>
  );

  if (stats.error) return <Page title="Statistiques" actions={actions}><ErrorState message="Impossible de charger les statistiques." onRetry={() => void stats.reload()} /></Page>;
  if (!stats.data) return <Page title="Statistiques" actions={actions}><PageSkeleton /></Page>;
  const s = stats.data;
  const student = s.students[studentIndex % Math.max(1, s.students.length)];
  const failed = s.failed[failedIndex];

  return (
    <Page title="Statistiques" actions={actions} bodyClassName="printable">
      <div className="kpis">
        <Kpi icon="clock" value={hoursMinutes(s.kpis.practiceMinutes)} label="de pratique par élève (moyenne)" detail={`${s.kpis.practiceTrend >= 0 ? "+" : ""}${String(Math.round(s.kpis.practiceTrend))} % sur la période précédente`} bordered />
        <Kpi icon="route" value={decimal(s.kpis.stepsDone)} label={`étapes franchies sur ${String(s.kpis.stepsTotal)}`} detail={`feuille de route ${s.kpis.roadmapName}`} bordered />
        <Kpi icon="clipboard" value={`${String(Math.round(s.kpis.onTimeRate))} %`} label="des devoirs rendus à temps" bordered />
        <Kpi icon="flame" value={`${decimal(s.kpis.streakDays)} j`} label="de série moyenne" detail="jours consécutifs de pratique" bordered />
      </div>
      <div className="stats-grid">
        <Card title="Notions" subtitle="Les mieux et les moins maîtrisées par la classe">
          <div className="col gap-12">
            {[...s.topics]
              .sort((a, b) => b.score - a.score)
              .map((t) => (
                <div key={t.label} className="col gap-4">
                  <div className="row between t12">
                    <span>{t.label}</span>
                    <b className="fw5">{Math.round(t.score)} %</b>
                  </div>
                  <span className="bar fluid" role="meter" aria-label={t.label} aria-valuenow={Math.round(t.score)} aria-valuemin={0} aria-valuemax={100}>
                    <i style={{ width: `${String(t.score)}%`, background: t.score >= 70 ? "var(--teal-600)" : t.score >= 50 ? "var(--warning)" : "var(--error)" }} />
                  </span>
                </div>
              ))}
          </div>
        </Card>
        <Card title="Questions les plus échouées">
          {s.failed.length === 0 && <Empty icon="check" title="Aucune question vraiment difficile" />}
          <div role="listbox" aria-label="Questions échouées">
            {s.failed.map((f, i) => (
              <button
                key={f.label}
                type="button"
                role="option"
                aria-selected={i === failedIndex}
                className="list-row w-full"
                style={{ textAlign: "left", background: i === failedIndex ? "var(--mint-100)" : undefined, borderRadius: 10 }}
                onClick={() => setFailedIndex(i)}
              >
                <div className="meta">
                  <b>{f.label}</b>
                  <span>
                    {f.source} · {plural(f.studentIds.length, "élève")}
                  </span>
                </div>
                <b className="fw5" style={{ color: f.rate < 53 ? "var(--error)" : "#B87A14" }}>
                  {Math.round(f.rate)} %
                </b>
              </button>
            ))}
          </div>
          {failed && (
            <div className="row gap-8 mt-12 wrap">
              <AsyncButton
                className="wbtn soft sm"
                disabled={failed.studentIds.length === 0}
                onClick={async () => {
                  await callApi("teacher.group.create", { classId, name: `À revoir : ${failed.label}`.slice(0, 60), memberIds: failed.studentIds, origin: `Statistiques · ${failed.source}`.slice(0, 80) });
                  toast.success(`Groupe créé avec ${plural(failed.studentIds.length, "élève")}`);
                }}
              >
                <Icon name="users" size={16} />
                Créer un groupe avec les élèves concernés
              </AsyncButton>
              <Link to={`/prof/classes/${classId}/equipes`} className="link t12">
                Voir les groupes
              </Link>
            </div>
          )}
        </Card>
        {student ? (
          <div className="wcard">
            <div className="row between">
              <div className="who">
                <Avatar name={student.firstName} tone={student.tone} size={34} />
                <div>
                  <b>{student.firstName}</b>
                  <span>Carte de compétences</span>
                </div>
              </div>
              <div className="row gap-4">
                <button type="button" className="ibtn" onClick={() => setStudentIndex((studentIndex - 1 + s.students.length) % s.students.length)} aria-label="Élève précédent">
                  <Icon name="back" size={16} />
                </button>
                <button type="button" className="ibtn" onClick={() => setStudentIndex((studentIndex + 1) % s.students.length)} aria-label="Élève suivant">
                  <Icon name="chev" size={16} />
                </button>
              </div>
            </div>
            <div style={{ display: "grid", placeItems: "center", marginTop: 10 }}>
              <Radar axes={SKILL_AXES} values={student.skills} compare={s.classAverage} label={`Compétences de ${student.firstName}`} />
            </div>
            <div className="row gap-16 t11 muted" style={{ justifyContent: "center" }}>
              <span className="row gap-4">
                <i style={{ width: 14, height: 3, background: "var(--teal-600)" }} />
                {student.firstName}
              </span>
              <span className="row gap-4">
                <i style={{ width: 14, height: 0, borderTop: "2px dashed #E79A6B" }} />
                moyenne de la classe
              </span>
            </div>
            <div className="row between mt-12 t12">
              <span className="muted">Pratique cette semaine</span>
              <b className="fw5">
                {student.weekMinutes} min · {plural(student.weekDays, "jour")}
              </b>
            </div>
          </div>
        ) : (
          <Empty icon="users" title="Aucun élève dans cette classe" />
        )}
      </div>
    </Page>
  );
}
