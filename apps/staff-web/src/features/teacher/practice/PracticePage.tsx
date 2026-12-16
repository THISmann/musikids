import { Fragment, useCallback, useEffect, useState } from "react";
import { localDay, type DailyDay, type TeacherPractice } from "@musikids/contracts/practice";
import { api, isApiError } from "../../../services/api";
import { useSession } from "../../../services/session/sessionStore";
import { SelectField } from "../../../ui/components/fields";
import { Card, Empty, ErrorState, Kpi, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { fmt, INSTRUMENT_LABELS, LEVEL_LABELS } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

const KIND_LABELS: Record<string, string> = { reading: "Lecture", rhythm: "Rythme", ear: "Oreille", play: "Instrument" };

function Strip({ days, today }: { days: readonly DailyDay[]; today: string }) {
  return (
    <div className="row" style={{ gap: 3 }} aria-label={`${String(days.filter((d) => d.done > 0).length)} jours de pratique sur 14`}>
      {days.map((d) => (
        <span
          key={d.day}
          title={`${new Date(`${d.day}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} : ${String(d.done)}/${String(d.total)}${d.minutes ? ` · ${String(d.minutes)} min` : ""}`}
          style={{
            width: 12,
            height: 22,
            borderRadius: 4,
            background: d.done === 0 ? "var(--ink-100, #eceeed)" : d.done >= d.total ? "var(--teal-600, #23837d)" : "var(--mint-200, #bfe8df)",
            outline: d.day === today ? "1.5px solid var(--ink-600)" : undefined,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Pratique quotidienne : pour chaque élève de mes classes, les points, la
 * série de jours, les 14 derniers jours et la réussite par type d'exercice.
 */
export default function PracticePage() {
  const [data, setData] = useState<TeacherPractice | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [classFilter, setClassFilter] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getPractice(localDay())
      .then((d) => alive && setData(d))
      .catch((error: unknown) => {
        if (isApiError(error, "unauthorized")) void useSession.getState().logout("expired");
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [version]);
  const reload = useCallback(() => {
    setFailed(false);
    setVersion((v) => v + 1);
  }, []);

  if (failed && !data) return <Page title="Pratique quotidienne"><ErrorState message="Impossible de charger la pratique des élèves." onRetry={reload} /></Page>;
  if (!data) return <Page title="Pratique quotidienne"><PageSkeleton /></Page>;

  const classes = [...new Set(data.students.map((s) => s.className))];
  const visible = data.students.filter((s) => !classFilter || s.className === classFilter);
  const today = visible.filter((s) => s.stats.days.at(-1)?.done);
  const week = visible.filter((s) => s.stats.days.slice(-7).some((d) => d.done > 0));
  const avgPoints = visible.length ? Math.round(visible.reduce((sum, s) => sum + s.stats.weekPoints, 0) / visible.length) : 0;

  return (
    <Page title="Pratique quotidienne" crumb="Le programme du jour de chaque élève, selon son instrument">
      <div className="row gap-12" style={{ flexWrap: "wrap" }}>
        <Kpi icon="sun" value={`${String(today.length)} / ${String(visible.length)}`} label="ont pratiqué aujourd'hui" />
        <Kpi icon="calendar" value={`${String(week.length)} / ${String(visible.length)}`} label="ont pratiqué cette semaine" />
        <Kpi icon="crown" value={avgPoints} label="points par élève sur 7 jours" />
      </div>
      <Card
        title="Élèves"
        subtitle="Chaque jour : lecture de notes, rythme, oreille et pratique de l'instrument. Case foncée : programme terminé ; claire : commencé."
        actions={classes.length > 1 ? <SelectField label="Classe" value={classFilter} onChange={setClassFilter} options={[{ value: "", label: "Toutes" }, ...classes.map((c) => ({ value: c, label: c }))]} /> : undefined}
      >
        {visible.length === 0 ? (
          <Empty icon="users" title="Aucun élève dans vos classes" />
        ) : (
          <table className="tbl mt-8">
            <thead>
              <tr>
                <th>Élève</th>
                <th>Instrument</th>
                <th>Niveau</th>
                <th>Série</th>
                <th>Points (7 j / total)</th>
                <th>14 derniers jours</th>
                <th>Dernière pratique</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => {
                const practised = s.stats.days.filter((d) => d.done > 0).length;
                return (
                  <Fragment key={s.id}>
                    <tr data-student={s.id} style={{ cursor: "pointer" }} onClick={() => setOpen(open === s.id ? null : s.id)}>
                      <td>
                        <button type="button" className="wbtn ghost" style={{ padding: 0 }} aria-expanded={open === s.id}>
                          <b>{s.firstName}</b>
                        </button>
                        <div className="t-cap muted">
                          {s.className} · {s.age} ans
                        </div>
                      </td>
                      <td>{INSTRUMENT_LABELS[s.instrument]}</td>
                      <td>{LEVEL_LABELS[s.level]}</td>
                      <td>{s.stats.streak > 0 ? <Tag tone="peach">{s.stats.streak} j</Tag> : <span className="muted">0</span>}</td>
                      <td>
                        <b>{s.stats.weekPoints}</b> <span className="muted">/ {s.stats.points}</span>
                      </td>
                      <td>
                        <Strip days={s.stats.days} today={data.today} />
                        <div className="t-cap muted">{practised} j sur 14</div>
                      </td>
                      <td className="t-cap">{s.stats.lastAt ? fmt.dateTime(s.stats.lastAt) : <span className="muted">Jamais</span>}</td>
                    </tr>
                    {open === s.id && (
                      <tr>
                        <td colSpan={7} style={{ background: "var(--mint-50, #f4fbf9)" }}>
                          <div className="row gap-12" style={{ flexWrap: "wrap" }}>
                            {Object.keys(KIND_LABELS).map((k) => (
                              <span key={k} className="t-cap">
                                {KIND_LABELS[k]} : <b>{s.stats.byKind[k] === undefined ? "—" : fmt.percent((s.stats.byKind[k] ?? 0) * 100)}</b>
                              </span>
                            ))}
                          </div>
                          <ul className="mt-8" style={{ listStyle: "none", padding: 0 }}>
                            {[...s.stats.days]
                              .reverse()
                              .filter((d) => d.done > 0)
                              .map((d) => (
                                <li key={d.day} className="t-cap">
                                  {new Date(`${d.day}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} : {d.done}/{d.total} exercices, réussite {fmt.percent(d.score * 100)}
                                  {d.minutes ? `, ${String(d.minutes)} min d'instrument` : ""}
                                </li>
                              ))}
                            {practised === 0 && <li className="t-cap muted">Aucune pratique sur les 14 derniers jours.</li>}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </Page>
  );
}
