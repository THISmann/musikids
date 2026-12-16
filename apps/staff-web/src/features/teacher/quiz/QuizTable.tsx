import { Link } from "react-router";
import type { Quiz } from "../../../services/api/contracts/quiz";
import { Tag, type TagTone } from "../../../ui/components/primitives";
import { fmt, plural } from "../../../ui/format";
import { questionCount } from "./quizUi";

const STATUS: Record<Quiz["status"], { label: string; tone: TagTone }> = {
  draft: { label: "Brouillon", tone: "grey" },
  scheduled: { label: "Programmé", tone: "info" },
  open: { label: "Salle ouverte", tone: "warn" },
  live: { label: "En direct", tone: "err" },
  done: { label: "Terminé", tone: "ok" },
};

/** Lien principal d'un quiz selon son état. */
function primaryAction(q: Quiz) {
  if (q.status === "live") return { to: `/prof/quiz/${q.id}/direct`, label: "Piloter" };
  if (q.status === "open") return { to: `/prof/quiz/${q.id}/attente`, label: "Salle d'attente" };
  if (q.status === "done") return null;
  return { to: `/prof/quiz/${q.id}`, label: "Composer" };
}

/** Tableau des quiz (liste générale et onglet Quiz d'une classe). */
export function QuizTable({ quizzes, showClass = false }: { quizzes: Quiz[]; showClass?: boolean }) {
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Quiz</th>
            {showClass && <th>Classe</th>}
            <th>Questions</th>
            <th>Mode</th>
            <th>Date</th>
            <th>Statut</th>
            <th>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {quizzes.map((q) => {
            const action = primaryAction(q);
            return (
              <tr key={q.id}>
                <td>
                  <Link to={`/prof/quiz/${q.id}`} className="fw5">
                    {q.title}
                  </Link>
                </td>
                {showClass && <td>{q.className}</td>}
                <td>{questionCount(q) ? plural(questionCount(q), "question") : <span className="muted2">Vide</span>}</td>
                <td>{q.settings.mode === "team" ? <Tag tone="lilac" icon="users">Équipes</Tag> : <Tag tone="grey">Individuel</Tag>}</td>
                <td className="nw">{q.scheduledAt ? fmt.dateTime(q.scheduledAt) : <span className="muted2">—</span>}</td>
                <td>
                  <Tag tone={STATUS[q.status].tone}>{STATUS[q.status].label}</Tag>
                </td>
                <td style={{ textAlign: "right" }}>
                  {action && (
                    <Link to={action.to} className={`wbtn sm ${q.status === "live" || q.status === "open" ? "pri" : "soft"}`}>
                      {action.label}
                    </Link>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
