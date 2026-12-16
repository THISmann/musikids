import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "../../../services/useApi";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Bar, ErrorState, Kpi, Note, Skeleton, Tag } from "../../../ui/components/primitives";
import { Page } from "../../../ui/layout/StaffShell";

/** Ateliers : catégories proposées aux élèves en libre accès, par popularité. */
export default function WorkshopsPage() {
  const workshops = useQuery("admin.workshops", {});
  const [filter, setFilter] = useState<"all" | "visible" | "free" | "hidden">("all");
  const rows = useMemo(() => {
    const list = [...(workshops.data ?? [])].sort((a, b) => b.plays - a.plays);
    if (filter === "visible") return list.filter((w) => w.visible);
    if (filter === "free") return list.filter((w) => w.free);
    if (filter === "hidden") return list.filter((w) => !w.visible);
    return list;
  }, [workshops.data, filter]);
  const max = Math.max(1, ...(workshops.data ?? []).map((w) => w.plays));
  const visible = (workshops.data ?? []).filter((w) => w.visible).length;
  const free = (workshops.data ?? []).filter((w) => w.free).length;

  return (
    <Page
      title="Ateliers"
      actions={
        <Link to="/admin/exercices" className="wbtn sec">
          <Icon name="layers" size={16} />
          Gérer les catégories
        </Link>
      }
    >
      {workshops.error ? <ErrorState message="Impossible de charger les ateliers." onRetry={() => void workshops.reload()} /> : null}
      <div className="kpis">
        <Kpi icon="headphones" value={visible} label="catégories visibles dans Ateliers" />
        <Kpi icon="gift" value={free} label="gratuites sans compte" />
        <Kpi icon="chart" value={(workshops.data ?? []).reduce((n, w) => n + w.plays, 0).toLocaleString("fr-FR")} label="parties jouées ce mois-ci" />
      </div>
      <div className="wcard flush">
        <div className="card-head" style={{ padding: "14px 18px 6px" }}>
          <h3>Par popularité</h3>
          <InlineSelect
            label="Filtrer"
            width={200}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "Toutes les catégories" },
              { value: "visible", label: "Visibles dans Ateliers" },
              { value: "free", label: "Gratuites sans compte" },
              { value: "hidden", label: "Masquées" },
            ]}
          />
        </div>
        {!workshops.data ? (
          <Skeleton height={300} />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Atelier</th>
                  <th className="hide-tablet">Thème</th>
                  <th>Parties</th>
                  <th>Ateliers</th>
                  <th>Sans compte</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => (
                  <tr key={w.id}>
                    <td className="fw5">{w.name}</td>
                    <td className="t12 muted hide-tablet">{w.theme}</td>
                    <td>
                      <span className="row gap-8">
                        <Bar value={(w.plays / max) * 100} width={80} label={`${String(w.plays)} parties`} />
                        <span className="t12 muted">{w.plays.toLocaleString("fr-FR")}</span>
                      </span>
                    </td>
                    <td>{w.visible ? <Tag tone="ok">Visible</Tag> : <Tag tone="grey">Masqué</Tag>}</td>
                    <td>{w.free ? <Tag tone="info">Gratuit</Tag> : <span className="t12 muted2">Compte requis</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Note tone="mint" icon="info">
        La visibilité dans l'onglet Ateliers et la gratuité se règlent par catégorie, dans « Exercices et catégories ».
      </Note>
    </Page>
  );
}
