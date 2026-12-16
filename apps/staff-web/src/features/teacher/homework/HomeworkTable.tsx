import { Link } from "react-router";
import type { Homework, HomeworkKind } from "../../../services/api/contracts/homework";
import { Bar, Empty, Tag, type TagTone } from "../../../ui/components/primitives";
import { fmt, plural } from "../../../ui/format";

const KIND: Record<HomeworkKind, { label: string; tone: TagTone }> = {
  exercise: { label: "Exercice", tone: "info" },
  category: { label: "Catégorie", tone: "lilac" },
  course: { label: "Cours", tone: "grey" },
  series: { label: "Série", tone: "info" },
  recording: { label: "Enregistrement", tone: "peach" },
  photo: { label: "Photo", tone: "peach" },
};

function status(h: Homework) {
  if (h.status === "draft") return <Tag tone="grey">Brouillon</Tag>;
  if (h.status === "scheduled") return <Tag tone="grey">Programmé {fmt.shortDate(h.publishAt)}</Tag>;
  if (h.status === "done") return <Tag tone="ok">Terminé</Tag>;
  return h.autoCorrected ? <Tag tone="ok">Correction auto</Tag> : <Tag tone="warn">En cours</Tag>;
}

/** Tableau des devoirs (9.1) : contenu, destinataires, échéance, rendus, correction. */
export function HomeworkTable({ items, showClass = true }: { items: Homework[]; showClass?: boolean }) {
  if (items.length === 0) return <Empty icon="clipboard" title="Aucun devoir ici" />;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Devoir</th>
            <th>Contenu</th>
            {showClass && <th>Destinataires</th>}
            <th>Échéance</th>
            <th>Rendus</th>
            <th>Correction</th>
            <th>Statut</th>
          </tr>
        </thead>
        <tbody>
          {items.map((h) => (
            <tr key={h.id}>
              <td>
                {h.hasResults ? (
                  <Link to={`/prof/devoirs/${h.id}/resultats`} className="fw5">
                    {h.title}
                  </Link>
                ) : (
                  <b className="fw5">{h.title}</b>
                )}
                <div className="t11 muted">{h.subtitle}</div>
              </td>
              <td>
                <Tag tone={KIND[h.kind].tone}>{KIND[h.kind].label}</Tag>
              </td>
              {showClass && <td>{h.audienceLabel}</td>}
              <td className="nw">{fmt.shortDate(h.dueAt)}</td>
              <td>
                <div className="row gap-8">
                  <Bar value={h.expected ? (h.submitted / h.expected) * 100 : 0} width={80} label={`Rendus ${h.title}`} />
                  <span className="t12 muted nw">
                    {h.submitted}/{h.expected}
                  </span>
                </div>
              </td>
              <td>
                {h.toCorrect > 0 ? (
                  <Link to="/prof/corrections" className="tag peach">
                    {plural(h.toCorrect, "à corriger", "à corriger")}
                  </Link>
                ) : h.hasResults ? (
                  <Link to={`/prof/devoirs/${h.id}/resultats`} className="link">
                    Résultats
                  </Link>
                ) : (
                  <span className="muted2">—</span>
                )}
              </td>
              <td>{status(h)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
