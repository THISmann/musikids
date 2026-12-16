import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { callApi, useQuery } from "../../../services/useApi";
import { toast } from "../../../ui/components/feedback";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { PhonePreview } from "../../../ui/components/PhonePreview";
import { Card, ErrorState, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";

/** 8.2 Catégorie : description, exercices par niveau, aperçu élève. */
export default function CategoryPage() {
  const { categoryId = "" } = useParams();
  const [params] = useSearchParams();
  const classId = params.get("classe");
  const cat = useQuery("catalog.category", { categoryId });
  const [previewId, setPreviewId] = useState<string | null>(null);

  if (cat.error) return <Page title="Catégorie"><ErrorState message="Catégorie introuvable." onRetry={() => void cat.reload()} /></Page>;
  if (!cat.data) return <Page title="Catégorie"><PageSkeleton /></Page>;
  const c = cat.data;
  const published = c.exercises.filter((e) => e.status === "published");
  const preview = c.exercises.find((e) => e.id === previewId) ?? published[0] ?? c.exercises[0];
  const suffix = classId ? `&classe=${classId}` : "";

  async function toggleFavorite() {
    try {
      await callApi("catalog.favorite", { categoryId: c.id, favorite: !c.favorite });
      cat.setData({ ...c, favorite: !c.favorite });
      toast.success(c.favorite ? "Retirée des favoris" : "Ajoutée aux favoris");
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <Page
      title={c.name}
      crumb={<Crumbs items={[{ label: "Catalogue", to: "/prof/catalogue" }, { label: c.themeName, to: `/prof/catalogue?theme=${c.themeId}` }]} />}
      actions={
        <>
          <button type="button" className="wbtn sec" aria-pressed={c.favorite} onClick={() => void toggleFavorite()}>
            <Icon name="star" size={16} style={{ color: c.favorite ? "var(--crown)" : undefined }} />
            {c.favorite ? "Favori" : "Ajouter aux favoris"}
          </button>
          <Link to={`/prof/donner?categorie=${c.id}${suffix}`} className="wbtn pri">
            Donner toute la catégorie
          </Link>
        </>
      }
    >
      <div className="split" style={{ gridTemplateColumns: "1fr 260px", alignItems: "start" }}>
        <div className="col gap-16 min0">
          <Card>
            <div className="row gap-16 top">
              <div className={`arch a-${c.tone}`} style={{ width: 70, height: 84, display: "grid", placeItems: "center", flex: "none" }}>
                <Illustration name="ill-staff" width={56} height={40} style={{ color: "var(--teal-700)" }} />
              </div>
              <div className="grow col gap-8">
                <p className="t13" style={{ lineHeight: 1.6 }}>
                  {c.description}
                </p>
                <div className="row gap-8 wrap">
                  <Tag tone="grey">{c.keyboard}</Tag>
                  <Tag tone="grey">
                    {c.ages[0]}-{c.ages[1]} ans
                  </Tag>
                  <Tag tone="grey">≈ {c.minutes} min</Tag>
                  <Tag tone={c.status === "published" ? "ok" : "warn"}>
                    {c.status === "published" ? "Publiée" : "Brouillon"} · v{c.version}
                  </Tag>
                </div>
              </div>
            </div>
          </Card>
          <Card title="Exercices de la catégorie" subtitle="Donner toute la catégorie tire les questions dans tous ses exercices publiés, selon les points faibles de chaque élève.">
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Niveau</th>
                    <th>Exercice</th>
                    <th className="hide-tablet">Questions</th>
                    <th className="hide-laptop">Utilisation</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {c.exercises.map((e) => (
                    <tr key={e.id} aria-current={preview?.id === e.id ? "true" : undefined}>
                      <td>
                        <Tag tone={e.level === 2 ? "info" : "grey"}>Niveau {e.level}</Tag>
                      </td>
                      <td>
                        <b className="fw5">{e.title}</b>
                        <div className="t11 muted">{e.detail}</div>
                      </td>
                      <td className="hide-tablet">{e.questions}</td>
                      <td className="hide-laptop">
                        {e.usage.length ? (
                          <div className="row gap-4 wrap">
                            {e.usage.map((u) => (
                              <Tag key={u} tone="grey">
                                {u}
                              </Tag>
                            ))}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <div className="row gap-4" style={{ justifyContent: "flex-end" }}>
                          <button type="button" className="ibtn" onClick={() => setPreviewId(e.id)} aria-label={`Aperçu de ${e.title}`} aria-pressed={preview?.id === e.id}>
                            <Icon name="eye" size={18} />
                          </button>
                          {e.status === "published" ? (
                            <Link to={`/prof/donner?exercice=${e.id}&dans=${c.id}${suffix}`} className="wbtn soft sm">
                              Donner
                            </Link>
                          ) : (
                            <Tag tone="warn">Bientôt</Tag>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        {preview && <PhonePreview key={preview.id} spec={preview.preview} badge={<Tag tone="info">Niveau {preview.level}</Tag>} />}
      </div>
    </Page>
  );
}
