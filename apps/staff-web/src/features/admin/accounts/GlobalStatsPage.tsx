import { useState } from "react";
import { Link } from "react-router";
import type { GlobalStats } from "../../../services/api/contracts/admin";
import { useQuery } from "../../../services/useApi";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Bar, Card, ErrorState, Kpi, PageSkeleton } from "../../../ui/components/primitives";
import { downloadText, fmt, toCsv } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";
import { JournalTable } from "./JournalTable";

const n = (v: number) => v.toLocaleString("fr-FR");

/** 12.4 Statistiques globales et extrait du journal des modifications. */
export default function GlobalStatsPage() {
  const stats = useQuery("admin.stats", {});
  const journal = useQuery("admin.journal", { limit: 8 });
  const [days, setDays] = useState<"7" | "14">("14");

  if (stats.error) return <Page title="Statistiques globales"><ErrorState message="Impossible de charger les statistiques." onRetry={() => void stats.reload()} /></Page>;
  if (!stats.data) return <Page title="Statistiques globales"><PageSkeleton /></Page>;
  const s = stats.data;
  const daily = s.daily.slice(-Number(days));

  return (
    <Page
      title="Statistiques globales"
      actions={
        <>
          <InlineSelect
            label="Période"
            width={180}
            value={days}
            onChange={setDays}
            options={[
              { value: "7", label: "7 derniers jours" },
              { value: "14", label: "14 derniers jours" },
            ]}
          />
          <button type="button" className="wbtn sec" onClick={() => exportCsv(s)}>
            <Icon name="download" size={16} />
            Exporter
          </button>
        </>
      }
    >
      <div className="kpis">
        <Kpi icon="users" value={n(s.activeStudents)} label="élèves actifs sur 7 jours" detail={`dont ${n(s.guestStudents)} sans compte (découverte)`} bordered />
        <Kpi icon="route" value={`${n(s.teachers)} · ${n(s.classes)}`} label="enseignants · classes" bordered />
        <Kpi icon="headphones" value={n(s.exercisesPlayed)} label="exercices joués cette semaine" detail={`${s.exercisesTrend >= 0 ? "+" : "−"} ${String(Math.abs(s.exercisesTrend))} %`} bordered />
        <Kpi icon="bolt" value={s.liveQuizzes} label="quiz en direct cette semaine" detail={`écart de timer médian : ${String(s.medianTimerSpreadMs)} ms`} bordered />
      </div>
      <div className="stats-global">
        <div className="col gap-16 min0">
          <Card title="Élèves actifs par jour">
            <DailyChart daily={daily} />
          </Card>
          <Card title="Ateliers les plus joués">
            {s.topWorkshops.map((w) => (
              <div key={w.name} className="row gap-12 t13 wrap" style={{ padding: "6px 0" }}>
                <span className="top-name">
                  <b className="fw5">{w.name}</b> <span className="t11 muted">· {w.theme}</span>
                </span>
                <Bar value={w.share} width="fluid" label={`${w.name} : ${String(w.share)} %`} />
              </div>
            ))}
          </Card>
        </div>
        <Card
          title="Journal des modifications"
          subtitle="Toute modification de contenu est journalisée : auteur, date, version"
          actions={
            <Link to="/admin/journal" className="wbtn ghost sm">
              Tout voir
            </Link>
          }
        >
          {journal.data ? <JournalTable entries={journal.data} compact /> : null}
        </Card>
      </div>
    </Page>
  );
}

function DailyChart({ daily }: { daily: GlobalStats["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.students));
  const first = daily[0];
  const last = daily.at(-1);
  return (
    <>
      <div className="daily-chart" role="img" aria-label={`Élèves actifs par jour, de ${String(Math.min(...daily.map((d) => d.students)))} à ${String(max)}`}>
        {daily.map((d) => {
          const day = new Date(d.day).getDay();
          return <span key={d.day} className={day === 0 || day === 6 ? "we" : ""} style={{ height: `${String(Math.max(4, (d.students / max) * 100))}%` }} title={`${fmt.shortDate(d.day)} : ${String(d.students)} élèves`} />;
        })}
      </div>
      <div className="row between t11 muted2 mt-8">
        <span>{first ? fmt.dayMonth(first.day) : ""}</span>
        <span>Week-ends plus calmes</span>
        <span>{last ? fmt.dayMonth(last.day) : ""}</span>
      </div>
    </>
  );
}

function exportCsv(s: GlobalStats) {
  const rows: (string | number)[][] = [
    ["Indicateur", "Valeur"],
    ["Élèves actifs (7 j)", s.activeStudents],
    ["Dont sans compte", s.guestStudents],
    ["Enseignants", s.teachers],
    ["Classes", s.classes],
    ["Exercices joués (semaine)", s.exercisesPlayed],
    ["Quiz en direct (semaine)", s.liveQuizzes],
    [],
    ["Jour", "Élèves actifs"],
    ...s.daily.map((d) => [new Date(d.day).toISOString().slice(0, 10), d.students]),
    [],
    ["Atelier", "Thème", "Part (%)"],
    ...s.topWorkshops.map((w) => [w.name, w.theme, w.share]),
  ];
  downloadText("musikids-statistiques.csv", toCsv(rows));
}
