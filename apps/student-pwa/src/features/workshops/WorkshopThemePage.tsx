import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import type { ExerciseRef } from "../../services/api/contracts";
import { useBests } from "../../services/progress/bests";
import { useSession } from "../../services/session/sessionStore";
import { Icon } from "../../ui/components/Icon";
import { AccountRequiredSheet } from "../classes/LockedClassSheet";
import { ArchArt } from "../shared/ArchArt";
import { ErrorState, LoadingState } from "../shared/states";
import { useWorkshops } from "../shared/useLearningData";

const ICON_COLOR: Record<ExerciseRef["color"], string> = {
  sand: "var(--wood-500)",
  peach: "var(--wood-500)",
  mint: "var(--teal-700)",
  pink: "var(--rose-600)",
  lilac: "var(--violet-500)",
  grey: "var(--teal-700)",
};

/** 3.9 Un atelier : tous les exercices ouverts, au choix. */
export function WorkshopThemePage() {
  const { themeId } = useParams();
  const guest = useSession((s) => s.status === "guest");
  const { workshops, status, retry } = useWorkshops();
  const bests = useBests();
  const [accountSheet, setAccountSheet] = useState(false);

  if (status === "error" && !workshops) {
    return (
      <main id="main" className="screen">
        <div className="content">
          <ErrorState onRetry={retry} />
        </div>
      </main>
    );
  }
  if (!workshops) return <LoadingState />;
  const theme = workshops.find((w) => w.id === themeId);
  if (!theme) return <Navigate to="/ateliers" replace />;

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <div className="topbar">
          <BackToWorkshops />
        </div>
        <div className="row gap-16 mt-8">
          <ArchArt art={theme.illustration} color={theme.color} height={104} style={{ width: 84, flex: "none" }} />
          <div>
            <h1 className="t-h1">{theme.name}</h1>
            <p className="t-cap muted mt-8">Tout est ouvert : pas d'étape, pas d'ordre à suivre.</p>
          </div>
        </div>
        <ul className="mt-16" style={{ listStyle: "none" }}>
          {theme.exercises.map((ex) => {
            const locked = guest && !ex.free;
            const best = bests[ex.id];
            const meta = (
              <>
                <span className={`avatar a-${ex.color}`} style={{ color: ICON_COLOR[ex.color] }} aria-hidden="true">
                  <Icon name={ex.icon} />
                </span>
                <span className="meta">
                  <b>{ex.name}</b>
                  <span>
                    {ex.description}
                    {best ? ` · meilleur ${Math.round(best.best * 10)}/10` : ""}
                  </span>
                </span>
                <span className={`icon-btn ${locked ? "" : "primary"}`} style={{ width: 36, height: 36 }} aria-hidden="true">
                  <Icon name={locked ? "lock" : "play"} size="sm" />
                </span>
              </>
            );
            return (
              <li key={ex.id}>
                {locked ? (
                  <button type="button" className="list-row" style={{ width: "100%", textAlign: "left" }} onClick={() => setAccountSheet(true)}>
                    {meta}
                    <span className="visually-hidden"> (réservé aux comptes)</span>
                  </button>
                ) : (
                  <Link to={ex.path} className="list-row">
                    {meta}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {guest && <p className="t-cap muted mt-12">Les exercices avec un cadenas sont réservés aux élèves inscrits.</p>}
      </div>
      <AccountRequiredSheet open={accountSheet} onClose={() => setAccountSheet(false)} />
    </main>
  );
}

function BackToWorkshops() {
  return (
    <Link to="/ateliers" className="icon-btn" aria-label="Retour aux ateliers">
      <Icon name="back" />
    </Link>
  );
}
