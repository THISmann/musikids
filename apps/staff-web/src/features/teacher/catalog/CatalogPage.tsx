import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { CategorySummary } from "../../../services/api/contracts/catalog";
import { callApi, useQuery } from "../../../services/useApi";
import { toast } from "../../../ui/components/feedback";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { Empty, ErrorState, Note, Skeleton, Tag } from "../../../ui/components/primitives";
import { plural } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

type Age = "all" | "5-7" | "7-9" | "8-12" | "10+";
const AGES: { value: Age; label: string }[] = [
  { value: "all", label: "Tous les âges" },
  { value: "5-7", label: "5-7 ans" },
  { value: "7-9", label: "7-9 ans" },
  { value: "8-12", label: "8-12 ans" },
  { value: "10+", label: "10 ans et plus" },
];

/** 8.1 Catalogue en lecture seule : thèmes, catégories, filtres, favoris. */
export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const themeId = params.get("theme") ?? undefined;
  const favorites = params.get("favoris") === "1";
  const classId = params.get("classe");
  const [query, setQuery] = useState("");
  const [age, setAge] = useState<Age>("all");
  const [instrument, setInstrument] = useState("all");
  const [duration, setDuration] = useState("all");
  const [open, setOpen] = useState<string | null>(themeId ?? null);

  const themes = useQuery("catalog.themes", {});
  const categories = useQuery("catalog.categories", {
    ...(themeId && !query ? { themeId } : {}),
    ...(query.trim() ? { query: query.trim() } : {}),
    ...(favorites ? { favorites: true } : {}),
    age,
  });

  const shown = (categories.data ?? []).filter(
    (c) =>
      (instrument === "all" || c.instruments.includes(instrument) || c.instruments.length === 0) &&
      (duration === "all" || (duration === "short" ? c.minutes <= 5 : c.minutes > 5)),
  );
  const theme = themes.data?.find((t) => t.id === themeId);
  const title = query.trim() ? `Recherche « ${query.trim()} »` : favorites ? "Mes favoris" : (theme?.name ?? "Tout le catalogue");
  const exerciseTotal = shown.reduce((n, c) => n + c.exerciseCount, 0);
  const instruments = [...new Set((categories.data ?? []).flatMap((c) => c.instruments))].sort();

  const select = (next: { theme?: string; favoris?: boolean }) => {
    const p = new URLSearchParams();
    if (next.theme) p.set("theme", next.theme);
    if (next.favoris) p.set("favoris", "1");
    if (classId) p.set("classe", classId);
    setQuery("");
    setParams(p, { replace: true });
  };

  async function toggleFavorite(c: CategorySummary) {
    try {
      await callApi("catalog.favorite", { categoryId: c.id, favorite: !c.favorite });
      if (categories.data) categories.setData(categories.data.map((x) => (x.id === c.id ? { ...x, favorite: !c.favorite } : x)));
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <Page
      title={title}
      crumb="Catalogue"
      actions={
        <div className="input pill search-box" style={{ width: 300 }}>
          <Icon name="search" size={16} />
          <input type="search" placeholder="Chercher un exercice, une notion…" aria-label="Chercher dans le catalogue" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
        </div>
      }
    >
      <Note icon="lock">
        <b>Catalogue en lecture seule.</b> Il est rédigé et mis à jour par l'équipe pédagogique (administrateur). Vous choisissez des exercices ou des
        catégories entières, et vous les donnez à vos classes sous la forme que vous voulez.
      </Note>
      <div className="split" style={{ gridTemplateColumns: "252px 1fr", alignItems: "start" }}>
        <nav className="wcard" style={{ padding: "14px 10px" }} aria-label="Thèmes du catalogue">
          <div className="t11 muted2 upper" style={{ letterSpacing: "0.08em", padding: "0 10px 8px" }}>
            Thèmes
          </div>
          <button type="button" className={`nav-item sm w-full ${!themeId && !favorites ? "on" : ""}`} onClick={() => select({})}>
            <Icon name="grid" size={14} />
            <span className="label">Tout le catalogue</span>
          </button>
          {themes.data?.map((t) => (
            <div key={t.id}>
              <button
                type="button"
                className={`nav-item sm w-full ${themeId === t.id ? "on" : ""}`}
                aria-expanded={open === t.id}
                onClick={() => {
                  setOpen(open === t.id ? null : t.id);
                  select({ theme: t.id });
                }}
              >
                <Icon name={open === t.id ? "down" : "chev"} size={14} />
                <span className="label">{t.name}</span>
                <span className="t11 muted2 ml-auto">{t.categories.length}</span>
              </button>
              {open === t.id &&
                t.categories.map((c) => (
                  <Link key={c.id} to={`/prof/catalogue/${c.id}${classId ? `?classe=${classId}` : ""}`} className="t12 ell" style={{ display: "block", padding: "4px 10px 4px 38px", borderRadius: 8, color: "var(--ink-600)" }}>
                    {c.name}
                  </Link>
                ))}
            </div>
          ))}
          {!themes.data && <Skeleton height={240} />}
          <div className="sep" style={{ margin: "10px 6px" }} />
          <RoadmapsLink />
          <button type="button" className={`nav-item sm w-full ${favorites ? "on" : ""}`} onClick={() => select({ favoris: true })}>
            <Icon name="star" size={16} style={{ color: "var(--crown)" }} />
            <span className="label">Mes favoris</span>
          </button>
        </nav>

        <div className="col gap-16 min0">
          <div className="row gap-8 wrap">
            <Icon name="filter" size={16} style={{ color: "var(--ink-600)" }} />
            <InlineSelect label="Âge" value={age} onChange={setAge} options={AGES} width={150} />
            <InlineSelect label="Instrument" value={instrument} onChange={setInstrument} options={[{ value: "all", label: "Tous instruments" }, ...instruments.map((i) => ({ value: i, label: i }))]} width={170} />
            <InlineSelect
              label="Durée"
              value={duration}
              onChange={setDuration}
              options={[
                { value: "all", label: "Toutes durées" },
                { value: "short", label: "5 min ou moins" },
                { value: "long", label: "Plus de 5 min" },
              ]}
              width={150}
            />
            <span className="grow" />
            {categories.data && (
              <span className="t12 muted">
                {plural(shown.length, "catégorie")} · {plural(exerciseTotal, "exercice")}
              </span>
            )}
          </div>
          {categories.error ? <ErrorState message="Impossible de charger le catalogue." onRetry={() => void categories.reload()} /> : null}
          <div className="cards-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 16 }}>
            {!categories.data && !categories.error && [0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} height={190} />)}
            {shown.map((c) => (
              <CategoryCard key={c.id} cat={c} classId={classId} onFavorite={() => void toggleFavorite(c)} />
            ))}
          </div>
          {categories.data && shown.length === 0 && <Empty icon="search" title={favorites ? "Aucun favori pour l'instant" : "Aucune catégorie ne correspond"} />}
        </div>
      </div>
    </Page>
  );
}

function RoadmapsLink() {
  const classes = useQuery("teacher.classes", {});
  const first = classes.data?.[0];
  if (!first) return null;
  return (
    <Link to={`/prof/feuilles-de-route/${first.roadmapId}?classe=${first.id}`} className="nav-item sm">
      <Icon name="route" size={16} />
      <span className="label">Feuilles de route</span>
    </Link>
  );
}

function CategoryCard({ cat, classId, onFavorite }: { cat: CategorySummary; classId: string | null; onFavorite: () => void }) {
  const suffix = classId ? `classe=${classId}` : "";
  return (
    <article className="wcard col gap-12" style={{ padding: 16 }}>
      <div className="row gap-12 top">
        <div className={`arch a-${cat.tone}`} style={{ width: 54, height: 62, display: "grid", placeItems: "center", flex: "none" }}>
          <Illustration name="ill-staff" width={42} height={30} style={{ color: "var(--teal-700)" }} />
        </div>
        <div className="grow min0">
          <Link to={`/prof/catalogue/${cat.id}${suffix ? `?${suffix}` : ""}`} className="fw6 t13" style={{ display: "block", lineHeight: 1.35 }}>
            {cat.name}
          </Link>
          <span className="t11 muted">{cat.summary}</span>
        </div>
        <button type="button" className="ibtn" onClick={onFavorite} aria-pressed={cat.favorite} aria-label={cat.favorite ? `Retirer ${cat.name} des favoris` : `Ajouter ${cat.name} aux favoris`}>
          <Icon name="star" size={18} style={{ color: cat.favorite ? "var(--crown)" : "var(--ink-300)" }} />
        </button>
      </div>
      <div className="row gap-8 wrap">
        <Tag tone="info">{cat.levelsLabel}</Tag>
        <span className="t11 muted nw">{plural(cat.exerciseCount, "exercice")}</span>
        <span className="t11 muted nw">· {cat.ages[0]}-{cat.ages[1]} ans</span>
      </div>
      {cat.lastGiven ? (
        <div className="t11 muted row gap-4">
          <Icon name="check" size={12} style={{ color: "var(--success)" }} />
          {cat.lastGiven}
        </div>
      ) : (
        <div className="t11 muted2">Jamais donnée à vos classes</div>
      )}
      <div className="row gap-8" style={{ marginTop: "auto" }}>
        <Link to={`/prof/catalogue/${cat.id}${suffix ? `?${suffix}` : ""}`} className="wbtn sm" style={{ flex: 1 }}>
          <Icon name="eye" size={16} />
          Voir
        </Link>
        <Link to={`/prof/donner?categorie=${cat.id}${suffix ? `&${suffix}` : ""}`} className="wbtn pri sm" style={{ flex: 1 }}>
          Donner
        </Link>
      </div>
    </article>
  );
}
