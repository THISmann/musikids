import { Navigate, useParams } from "react-router";
import { TopBar } from "../../ui/components/TopBar";
import { ErrorState, LoadingState } from "../shared/states";
import { useClasses } from "../shared/useLearningData";
import { ClassItemRow } from "./ClassItemRow";

/** 3.10 Une classe : message du professeur et exercices qu'il a choisis. */
export default function ClassDetailPage() {
  const { classId } = useParams();
  const { classes, status, retry } = useClasses();

  if (status === "error" && !classes) {
    return (
      <main id="main" className="screen">
        <div className="content">
          <ErrorState onRetry={retry} />
        </div>
      </main>
    );
  }
  if (!classes) return <LoadingState />;
  const classroom = classes.find((c) => c.id === classId);
  if (!classroom) return <Navigate to="/classes" replace />;

  const initial = classroom.teacher.replace(/^M(me|\.)?\s*/, "").charAt(0) || "P";

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <TopBar fallback="/classes">
          <div className="grow">
            <h1 className="t-h2">{classroom.name}</h1>
            <div className="t-cap muted">
              {classroom.teacher} · {classroom.studentCount} élèves
            </div>
          </div>
        </TopBar>
        {classroom.message && (
          <div className="tile a-mint row gap-12 mt-8" style={{ padding: "12px 14px" }}>
            <span className="avatar sm" style={{ background: "#fff", color: "var(--teal-700)" }} aria-hidden="true">
              {initial}
            </span>
            <div className="grow">
              <div className="t-label">Message de {classroom.teacher}</div>
              <div className="t-cap muted">« {classroom.message} »</div>
            </div>
          </div>
        )}
        <h2 className="t-h2 mt-24">Exercices du professeur</h2>
        <ul style={{ listStyle: "none" }}>
          {classroom.items.map((item) => (
            <li key={item.id}>
              <ClassItemRow item={item} />
            </li>
          ))}
        </ul>
        <p className="t-cap muted mt-12">
          Ton professeur choisit la forme : quiz en direct, devoir, enregistrement, quiz d'équipe ou série d'atelier.
        </p>
      </div>
    </main>
  );
}
