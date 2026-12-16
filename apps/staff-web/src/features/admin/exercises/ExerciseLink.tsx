import { Link } from "react-router";
import { useQuery } from "../../../services/useApi";
import { Tag } from "../../../ui/components/primitives";
import { STATUS_TAG } from "../contentUi";

/** Lien vers l'éditeur d'un exercice, avec son titre et son statut. */
export function ExerciseLink({ id }: { id: string }) {
  const { data } = useQuery("admin.exercise", { exerciseId: id });
  return (
    <Link to={`/admin/exercices/${id}`} className="row gap-8 between exercise-link">
      <span className="t12 ell">{data ? `${data.levelLabel} · ${data.title}` : "…"}</span>
      {data && <Tag tone={STATUS_TAG[data.status].tone}>{data.draftVersion ? `Brouillon v${String(data.draftVersion)}` : STATUS_TAG[data.status].label}</Tag>}
    </Link>
  );
}
