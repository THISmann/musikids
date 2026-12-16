import { useEffect } from "react";
import { Link } from "react-router";
import { activityLabel, DAILY_ITEMS, dailyPlan, localDay, POINTS, type DailyItem } from "@musikids/contracts/practice";
import { usePractice } from "../../services/progress/practice";
import { useSession } from "../../services/session/sessionStore";
import { ProgressBar } from "../../ui/components/controls";
import { Icon, type IconName } from "../../ui/components/Icon";
import { ErrorState, LoadingState } from "../shared/states";

const KIND: Record<DailyItem["kind"], { icon: IconName; tone: string; label: string }> = {
  reading: { icon: "book", tone: "a-pink", label: "Lecture" },
  rhythm: { icon: "music", tone: "a-sand", label: "Rythme" },
  ear: { icon: "headphones", tone: "a-lilac", label: "Oreille" },
  play: { icon: "mic", tone: "a-mint", label: "Instrument" },
};

const EVENT_LABELS: Record<string, string> = {
  exercise: "Exercice",
  daily: "Programme du jour",
  "daily-bonus": "Programme terminé",
  lesson: "Leçon lue",
  quiz: "Quiz d'étape",
  pass: "Étape réussie",
};

const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "narrow" });

/** Quotidien : le programme du jour selon l'instrument, la série de jours et les points. */
export default function DailyPage() {
  const profile = useSession((s) => s.profile);
  const { daily, status, load } = usePractice();

  useEffect(() => {
    void load();
  }, [load]);

  if (!profile) return <LoadingState />;
  const today = localDay();
  const plan = dailyPlan(profile.instrument, today);
  const state = daily?.day === today ? daily : null;
  const done = (ref: string) => state?.entries.find((e) => e.ref === ref);
  const count = plan.filter((item) => done(item.ref)).length;

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <div>
            <div className="t-cap muted">Chaque jour un peu</div>
            <h1 className="t-h1">Quotidien</h1>
          </div>
          {state && (
            <span className="chip soft" style={{ color: "var(--amber-700)" }} aria-label={`${String(state.points.total)} points`}>
              <Icon name="crown" size="sm" style={{ color: "var(--star)" }} />
              {state.points.total} pts
            </span>
          )}
        </header>

        {status === "error" && !state && <ErrorState onRetry={() => void load()} text="Impossible de charger ton programme." />}
        {!state && status !== "error" && <LoadingState />}
        {state && (
          <>
            <div className="row gap-12 mt-16" style={{ flexWrap: "wrap" }}>
              <div className="tile a-peach grow center" style={{ minWidth: 120 }}>
                <div className="t-h1" style={{ color: "#B25A22" }}>
                  {state.streak}
                </div>
                <div className="t-cap muted">jour{state.streak > 1 ? "s" : ""} de suite</div>
              </div>
              <div className="tile a-sand grow center" style={{ minWidth: 120 }}>
                <div className="t-h1">{state.points.today}</div>
                <div className="t-cap muted">points aujourd'hui</div>
              </div>
              <div className="tile a-mint grow center" style={{ minWidth: 120 }}>
                <div className="t-h1">{state.points.week}</div>
                <div className="t-cap muted">points cette semaine</div>
              </div>
            </div>

            <section aria-labelledby="plan-title" className="mt-24">
              <div className="section-head" style={{ marginTop: 0 }}>
                <h2 id="plan-title" className="t-h2">
                  Mon programme du jour
                </h2>
                <span className="t-cap muted">
                  {count}/{DAILY_ITEMS} faits
                </span>
              </div>
              <ProgressBar value={count / DAILY_ITEMS} wide className="teal mt-8" label={`${String(count)} exercices faits sur ${String(DAILY_ITEMS)}`} />
              <p className="t-cap muted mt-8">
                Chaque exercice rapporte de 5 à 10 points, et {POINTS.dailyBonus} points de bonus quand tout est fait. Ton professeur voit ta pratique.
              </p>
              <ul className="mt-8" style={{ listStyle: "none" }}>
                {plan.map((item) => {
                  const entry = done(item.ref);
                  const kind = KIND[item.kind];
                  return (
                    <li key={item.ref}>
                      <Link to={item.path} className="list-row" data-daily={item.ref}>
                        <span className={`avatar ${kind.tone}`} aria-hidden="true">
                          <Icon name={entry ? "check" : kind.icon} />
                        </span>
                        <span className="meta grow">
                          <b>
                            {kind.label} · {item.title}
                          </b>
                          <span>{item.subtitle}</span>
                        </span>
                        <span className="t-cap" style={{ whiteSpace: "nowrap", color: entry ? "var(--teal-700)" : "var(--ink-600)" }}>
                          {entry ? (item.ref === "play" ? `Fait · ${String(entry.minutes)} min` : `Fait · ${String(Math.round(entry.score * 100))} %`) : "À faire"}
                        </span>
                        <span className="icon-btn primary" style={{ width: 36, height: 36 }} aria-hidden="true">
                          <Icon name={entry ? "replay" : "play"} size="sm" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="history-title" className="mt-24">
              <h2 id="history-title" className="t-h2">
                Mes 14 derniers jours
              </h2>
              <div className="row gap-8 mt-12" style={{ flexWrap: "wrap" }}>
                {state.history.slice(-14).map((d) => (
                  <div key={d.day} className="col center" style={{ alignItems: "center", gap: 4 }}>
                    <span
                      title={`${d.day} : ${String(d.done)}/${String(d.total)}`}
                      aria-label={`${new Date(`${d.day}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} : ${String(d.done)} exercices sur ${String(d.total)}`}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        background: d.done === 0 ? "var(--ink-100)" : d.done >= d.total ? "var(--teal-600)" : "var(--mint-200)",
                        outline: d.day === today ? "2px solid var(--teal-700)" : undefined,
                      }}
                    />
                    <span className="t-cap muted">{shortDay(d.day)}</span>
                  </div>
                ))}
              </div>
            </section>

            {state.points.recent.length > 0 && (
              <section aria-labelledby="points-title" className="mt-24">
                <h2 id="points-title" className="t-h2">
                  Mes derniers points
                </h2>
                <ul className="mt-8" style={{ listStyle: "none" }}>
                  {state.points.recent.slice(0, 8).map((e) => (
                    <li key={`${e.kind}-${e.ref}-${String(e.at)}`} className="row between t-body" style={{ padding: "6px 0", borderBottom: "1px solid var(--ink-100)" }}>
                      <span>
                        {EVENT_LABELS[e.kind] ?? e.kind}
                        <span className="t-cap muted"> · {activityLabel(e.ref)}</span>
                      </span>
                      <b style={{ color: "var(--amber-700)" }}>+{e.points}</b>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
