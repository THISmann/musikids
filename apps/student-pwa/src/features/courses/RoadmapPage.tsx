import { type RefObject, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import { formatDecimal, quizStars } from "@musikids/music-core/exercises/scoring";
import type { Step } from "../../services/api/contracts";
import { useSession } from "../../services/session/sessionStore";
import { Stars } from "../../ui/components/controls";
import { Icon } from "../../ui/components/Icon";
import { TopBar } from "../../ui/components/TopBar";
import { AccountRequiredSheet } from "../classes/LockedClassSheet";
import { ErrorState, LoadingState } from "../shared/states";
import { useCurriculum } from "../shared/useLearningData";
import { currentStepNumber, moduleStars, stepState, type StepState } from "./roadmap";

/** 3.3 Feuille de route d'un module : du bas vers le haut, sans sauter d'étape. */
export function RoadmapPage() {
  const { moduleId } = useParams();
  const guest = useSession((s) => s.status === "guest");
  const { curriculum, status, progress, retry } = useCurriculum();
  const [accountSheet, setAccountSheet] = useState(false);
  const currentRef = useRef<HTMLLIElement>(null);

  const module = curriculum?.modules.find((m) => m.id === moduleId);

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "center" });
  }, [module]);

  if (status === "error" && !curriculum) {
    return (
      <main id="main" className="screen">
        <div className="content">
          <ErrorState onRetry={retry} />
        </div>
      </main>
    );
  }
  if (!curriculum) return <LoadingState />;
  if (!module) return <Navigate to="/cours" replace />;

  const current = Math.min(currentStepNumber(module, progress), module.totalSteps);

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <TopBar fallback="/cours">
          <div className="grow">
            <h1 className="t-h2">{module.name}</h1>
            <div className="t-cap muted">
              {module.level} · étape {current} sur {module.totalSteps}
            </div>
          </div>
          <span className="chip soft" style={{ color: "var(--amber-700)" }}>
            <Icon name="star" size="sm" style={{ color: "var(--star)" }} />
            {formatDecimal(moduleStars(module, progress))}
          </span>
        </TopBar>

        <div className="tile a-sand row gap-12 mt-8" style={{ padding: "10px 14px" }}>
          <Icon name="star" size="sm" style={{ color: "var(--amber-600)", flex: "none" }} />
          <span className="t-cap">
            Lis le cours, puis réussis le quiz : <b>7/10</b> minimum (3,5 ★) pour monter d'une étape.
          </span>
        </div>
        {guest && (
          <p className="t-cap muted mt-8">
            Mode découverte : les étapes 1 à {module.steps.filter((s) => s.free).length} sont gratuites.
          </p>
        )}

        <ol className="roadmap" aria-label={`Étapes du module ${module.name}, de la première à la dernière`}>
          {module.steps.map((step) => {
            const state = stepState(step, module, progress, guest);
            return (
              <RoadStep
                key={step.id}
                step={step}
                state={state}
                moduleId={module.id}
                score={progress[step.id]?.bestScore}
                nodeRef={state === "current" || state === "account" ? currentRef : undefined}
                onLocked={() => setAccountSheet(true)}
              />
            );
          })}
        </ol>
      </div>
      <AccountRequiredSheet open={accountSheet} onClose={() => setAccountSheet(false)} />
    </main>
  );
}

const STATE_TEXT: Record<StepState, string> = {
  done: "Réussie",
  current: "À toi !",
  locked: "Verrouillée",
  account: "Avec un compte",
};

function RoadStep({
  step,
  state,
  moduleId,
  score,
  nodeRef,
  onLocked,
}: {
  step: Step;
  state: StepState;
  moduleId: string;
  score: number | undefined;
  nodeRef: RefObject<HTMLLIElement | null> | undefined;
  onLocked: () => void;
}) {
  const detail = state === "done" && score !== undefined ? `${score}/10` : state === "locked" ? step.subtitle : STATE_TEXT[state];
  const label = (
    <div>
      <div className="t-label label">
        {step.number} · {step.title}
      </div>
      <div className={`t-cap ${state === "current" ? "teal" : "muted"}`}>{detail}</div>
      {state === "done" && score !== undefined && (
        <div className="mt-4">
          <Stars value={quizStars(score, 10)} />
        </div>
      )}
    </div>
  );
  const node = (
    <span className={`road-node ${state === "account" ? "locked" : state}`} aria-hidden="true">
      <Icon name={state === "done" ? "check" : state === "current" ? "play" : "lock"} style={state === "current" ? { width: 30, height: 30 } : undefined} />
    </span>
  );
  const accessible = `Étape ${step.number}, ${step.title} : ${STATE_TEXT[state]}${score !== undefined ? `, ${score} sur 10` : ""}`;
  const to = `/cours/${moduleId}/etape/${step.id}`;

  return (
    <li ref={nodeRef} className={`road-step${state === "done" ? " is-done" : ""}`}>
      <div className="side-left">{label}</div>
      {state === "locked" ? (
        <span role="img" aria-label={accessible}>
          {node}
        </span>
      ) : state === "account" ? (
        <button type="button" onClick={onLocked} aria-label={accessible} style={{ borderRadius: "50%" }}>
          {node}
        </button>
      ) : (
        <Link to={to} aria-label={accessible} style={{ borderRadius: "50%" }}>
          {node}
        </Link>
      )}
      <div className="side-right">{label}</div>
    </li>
  );
}
