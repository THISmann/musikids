import { Link } from "react-router";
import { formatDecimal } from "@musikids/music-core/exercises/scoring";
import { ProgressBar } from "../../ui/components/controls";
import { Icon } from "../../ui/components/Icon";
import { ArchArt } from "../shared/ArchArt";
import { ErrorState, LoadingState } from "../shared/states";
import { useCurriculum } from "../shared/useLearningData";
import { currentStepNumber, totalStars } from "./roadmap";

/** 3.2 Cours : la grille des modules (solfège et instruments), puis le recueil de canons. */
export function ModulesPage() {
  const { curriculum, status, progress, retry } = useCurriculum();

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <div>
            <div className="t-cap muted">Apprendre</div>
            <h1 className="t-h1">Les modules</h1>
          </div>
          {curriculum && (
            <span className="chip soft" style={{ color: "var(--amber-700)" }} aria-label={`${formatDecimal(totalStars(curriculum.modules, progress))} étoiles`}>
              <Icon name="star" size="sm" style={{ color: "var(--star)" }} />
              {formatDecimal(totalStars(curriculum.modules, progress))}
            </span>
          )}
        </header>

        {status === "error" && !curriculum && <ErrorState onRetry={retry} />}
        {!curriculum && status !== "error" && <LoadingState />}
        {curriculum && (
          <ul className="arch-grid" style={{ listStyle: "none", paddingTop: 16 }}>
            {curriculum.modules.map((m) => {
              const current = currentStepNumber(m, progress);
              const started = current > 1;
              const finished = current > m.totalSteps;
              return (
                <li key={m.id}>
                  <Link to={`/cours/${m.id}`} className="arch-card">
                    <ArchArt art={m.illustration} color={m.color} />
                    <span className="t-label mt-8">{m.name}</span>
                    <span className="t-cap muted">
                      {finished ? "Terminé !" : started ? `Étape ${current} / ${m.totalSteps}` : "Commencer"}
                    </span>
                    <ProgressBar
                      value={(current - 1) / m.totalSteps}
                      className="teal"
                      label={`Progression ${m.name}`}
                    />
                  </Link>
                </li>
              );
            })}
            <li>
              <Link to="/exercice/canon" className="arch-card">
                <ArchArt art="ill-staff" color="sand" />
                <span className="t-label mt-8">Canons</span>
                <span className="t-cap muted">Portée et métronome</span>
              </Link>
            </li>
            <li>
              <Link to="/lecteur" className="arch-card">
                <ArchArt art="ill-piano" color="lilac" />
                <span className="t-label mt-8">Lecteur MusicXML</span>
                <span className="t-cap muted">Ouvrir, transposer, écouter</span>
              </Link>
            </li>
          </ul>
        )}
      </div>
    </main>
  );
}
