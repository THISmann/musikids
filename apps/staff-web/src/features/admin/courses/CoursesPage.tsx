import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "../../../services/useApi";
import { TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { ErrorState, Note, Skeleton, Tag } from "../../../ui/components/primitives";
import { plural } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";
import { STEP_STATE_TAG } from "./courseUi";

/** Cours de toutes les feuilles de route, groupés par feuille. */
export default function CoursesPage() {
  const courses = useQuery("admin.courses", {});
  const [search, setSearch] = useState("");
  const data = courses.data;
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { roadmapId: string; name: string; items: NonNullable<typeof data> }>();
    for (const c of data ?? []) {
      if (q && !c.title.toLowerCase().includes(q) && !c.roadmapName.toLowerCase().includes(q)) continue;
      const g = map.get(c.roadmapId) ?? { roadmapId: c.roadmapId, name: c.roadmapName, items: [] };
      g.items.push(c);
      map.set(c.roadmapId, g);
    }
    return [...map.values()];
  }, [data, search]);

  return (
    <Page title="Cours">
      <div className="row between wrap gap-12">
        <TextField label="Chercher un cours" value={search} onChange={setSearch} icon="search" placeholder="Titre d'étape ou feuille de route" maxLength={60} className="w-320" />
        <span className="t12 muted">Le cours précède le quiz d'étape et commence toujours par une écoute.</span>
      </div>
      {courses.error ? <ErrorState message="Impossible de charger les cours." onRetry={() => void courses.reload()} /> : null}
      {!courses.data ? (
        <Skeleton height={320} />
      ) : groups.length === 0 ? (
        <Note tone="sand" icon="search">
          Aucun cours ne correspond à « {search} ».
        </Note>
      ) : (
        groups.map((g) => (
          <section key={g.roadmapId} className="wcard flush">
            <div className="card-head" style={{ padding: "14px 18px 6px" }}>
              <h3>{g.name}</h3>
              <Link to={`/admin/feuilles-de-route/${g.roadmapId}`} className="wbtn soft sm">
                <Icon name="route" size={16} />
                Feuille de route
              </Link>
            </div>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th style={{ width: 60 }}>Étape</th>
                    <th>Cours</th>
                    <th>Activités</th>
                    <th>Statut</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {g.items.map((c) => (
                    <tr key={c.id}>
                      <td className="muted">{c.step}</td>
                      <td>
                        <Link to={`/admin/cours/${c.id}`} className="fw5">
                          {c.title}
                        </Link>
                      </td>
                      <td>{plural(c.activities, "activité")}</td>
                      <td>
                        <Tag tone={STEP_STATE_TAG[c.state].tone}>{STEP_STATE_TAG[c.state].label}</Tag>
                      </td>
                      <td className="right">
                        <Link to={`/admin/cours/${c.id}`} className="wbtn soft sm">
                          <Icon name="edit" size={16} />
                          Modifier
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </Page>
  );
}
