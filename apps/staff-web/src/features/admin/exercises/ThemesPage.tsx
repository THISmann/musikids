import { useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router";
import type { AdminCategory, AdminTheme } from "../../../services/api/contracts/admin";
import type { Tone } from "../../../services/api/contracts/common";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { SelectField, TextArea, TextField } from "../../../ui/components/fields";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { ErrorState, Note, PageSkeleton, SwitchRow, Tag, Toggle } from "../../../ui/components/primitives";
import { plural } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";
import { STATUS_TAG } from "../contentUi";
import { ExerciseLink } from "./ExerciseLink";

const TONES: Tone[] = ["mint", "peach", "lilac", "sand", "pink"];
const AGES = Array.from({ length: 16 }, (_, i) => i + 3);

type CategoryForm = { id: string | null; name: string; description: string; ages: [number, number]; order: number; tone: Tone; workshops: boolean; free: boolean };

const toForm = (c: AdminCategory): CategoryForm => ({ id: c.id, name: c.name, description: c.description, ages: c.ages, order: c.order, tone: c.tone, workshops: c.workshops, free: c.free });

/** 11.1 Thèmes, catégories et ateliers : ordre des thèmes, visibilité dans Ateliers, gratuité sans compte. */
export default function ThemesPage() {
  const themes = useQuery("admin.themes", {});
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ themeId: string; value: CategoryForm } | null>(null);

  if (themes.error) return <Page title="Exercices et catégories"><ErrorState message="Impossible de charger le catalogue." onRetry={() => void themes.reload()} /></Page>;
  if (!themes.data) return <Page title="Exercices et catégories"><PageSkeleton /></Page>;
  const list = themes.data;
  const theme = list.find((t) => t.id === params.get("theme")) ?? list[0];
  if (!theme) return <Page title="Exercices et catégories"><Note>Aucun thème.</Note></Page>;
  const themeId = theme.id;
  const selected = theme.categories.find((c) => c.id === params.get("categorie"));
  const editing = form && form.themeId === theme.id && (form.value.id === null || form.value.id === selected?.id) ? form.value : selected ? toForm(selected) : null;

  const select = (next: { theme?: string; categorie?: string | null }) => {
    setForm(null);
    const p = new URLSearchParams(params);
    if (next.theme) {
      p.set("theme", next.theme);
      p.delete("categorie");
    }
    if (next.categorie !== undefined) {
      if (next.categorie) p.set("categorie", next.categorie);
      else p.delete("categorie");
    }
    setParams(p, { replace: true });
  };

  async function save(themeId: string, value: CategoryForm, themeOrder?: string[]) {
    const next = await callApi("admin.category.save", { themeId, ...value, name: value.name.trim(), description: value.description.trim(), ...(themeOrder ? { themeOrder } : {}) });
    themes.setData(next);
    return next;
  }

  async function quickToggle(c: AdminCategory, patch: Partial<CategoryForm>) {
    try {
      await save(themeId, { ...toForm(c), ...patch });
      toast.success("Catégorie mise à jour");
    } catch (e) {
      toast.error(e);
    }
  }

  async function reorderThemes(from: number, to: number) {
    const order = list.map((t) => t.id);
    const [id] = order.splice(from, 1);
    if (!id || from === to) return;
    order.splice(to, 0, id);
    const anchorTheme = list.find((t) => t.categories.length > 0);
    const anchor = anchorTheme?.categories[0];
    if (!anchorTheme || !anchor) return;
    try {
      await save(anchorTheme.id, toForm(anchor), order);
      toast.success("Ordre des thèmes enregistré");
    } catch (e) {
      toast.error(e);
    }
  }

  return (
    <Page
      title={theme.name}
      crumb={<span>Exercices et catégories</span>}
      actions={
        <button
          type="button"
          className="wbtn pri"
          onClick={() => {
            setForm({ themeId: theme.id, value: { id: null, name: "", description: "", ages: [6, 12], order: theme.categories.length + 1, tone: "mint", workshops: false, free: false } });
            const p = new URLSearchParams(params);
            p.delete("categorie");
            setParams(p, { replace: true });
          }}
        >
          <Icon name="plus" size={16} />
          Nouvelle catégorie
        </button>
      }
    >
      <div className="themes-layout">
        <nav className="wcard" style={{ padding: "14px 10px" }} aria-label="Thèmes">
          <div className="t11 muted2 upper" style={{ padding: "0 8px 8px" }}>
            Thèmes
          </div>
          <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {list.map((t, i) => (
              <ThemeRow key={t.id} theme={t} index={i} active={t.id === theme.id} onSelect={() => select({ theme: t.id })} onMove={(from, to) => void reorderThemes(from, to)} />
            ))}
          </ol>
          <div className="t11 muted2" style={{ padding: "10px 8px 0", lineHeight: 1.5 }}>
            Glisser pour changer l'ordre d'affichage dans l'onglet Ateliers.
          </div>
        </nav>

        <div className="wcard flush min0">
          <div className="tbl-wrap">
            <table className="tbl tight">
              <thead>
                <tr>
                  <th>Catégorie · type</th>
                  <th>Niveaux</th>
                  <th>Exercices</th>
                  <th>Ateliers</th>
                  <th>Sans compte</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {theme.categories.map((c) => (
                  <tr key={c.id} aria-current={c.id === selected?.id ? true : undefined}>
                    <td>
                      <button type="button" className="link-btn fw5" onClick={() => select({ categorie: c.id })}>
                        {c.name}
                      </button>
                      <span className="mono t11 muted" style={{ display: "block" }}>
                        {c.type}
                      </span>
                    </td>
                    <td>{c.levels}</td>
                    <td>{c.exercises}</td>
                    <td>
                      <Toggle checked={c.workshops} onChange={(v) => void quickToggle(c, { workshops: v })} label={`${c.name} : proposée dans Ateliers`} />
                    </td>
                    <td>
                      <Toggle checked={c.free} onChange={(v) => void quickToggle(c, { free: v })} label={`${c.name} : gratuite sans compte`} />
                    </td>
                    <td>
                      <Tag tone={STATUS_TAG[c.status].tone}>{STATUS_TAG[c.status].label}</Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {editing ? (
          <CategoryPanel
            key={editing.id ?? "new"}
            value={editing}
            category={editing.id ? selected ?? null : null}
            onChange={(value) => setForm({ themeId: theme.id, value })}
            onSave={async (value) => {
              const next = await save(theme.id, value);
              toast.success(value.id ? "Catégorie enregistrée" : "Catégorie créée en brouillon");
              setForm(null);
              if (!value.id) {
                const created = next.find((t) => t.id === theme.id)?.categories.find((c) => c.name === value.name.trim());
                if (created) select({ categorie: created.id });
              }
            }}
          />
        ) : (
          <div className="wcard col gap-12" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            <Icon name="layers" />
            <span className="t13 muted">Choisissez une catégorie pour la modifier.</span>
          </div>
        )}
      </div>
    </Page>
  );
}

function ThemeRow({ theme, index, active, onSelect, onMove }: { theme: AdminTheme; index: number; active: boolean; onSelect: () => void; onMove: (from: number, to: number) => void }) {
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData("text/plain"));
    if (!Number.isNaN(from)) onMove(from, index);
  };
  return (
    <li draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", String(index))} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <button type="button" className={`nav-item sm w-full ${active ? "on" : ""}`} aria-current={active ? "page" : undefined} onClick={onSelect} style={{ height: 36 }}>
        <Icon name="grip" size={14} style={{ color: "#9AA5A5", cursor: "grab" }} />
        <span>{theme.name}</span>
        <span className="t11 muted2" style={{ marginLeft: "auto" }}>
          {theme.categories.length}
        </span>
      </button>
    </li>
  );
}

function CategoryPanel({ value, category, onChange, onSave }: { value: CategoryForm; category: AdminCategory | null; onChange: (v: CategoryForm) => void; onSave: (v: CategoryForm) => Promise<void> }) {
  const set = <K extends keyof CategoryForm>(key: K, v: CategoryForm[K]) => onChange({ ...value, [key]: v });
  const valid = value.name.trim().length >= 3 && value.ages[0] <= value.ages[1];
  return (
    <div className="wcard col gap-12">
      <b className="fw6">{value.id ? "Catégorie" : "Nouvelle catégorie"}</b>
      <TextField label="Nom" value={value.name} onChange={(v) => set("name", v)} maxLength={80} />
      <TextArea label="Description (vue par les professeurs)" value={value.description} onChange={(v) => set("description", v)} maxLength={300} rows={3} />
      <div className="grid2" style={{ gap: 10 }}>
        <SelectField label="Âge mini" value={String(value.ages[0])} onChange={(v) => set("ages", [Number(v), value.ages[1]])} options={AGES.map((a) => ({ value: String(a), label: `${String(a)} ans` }))} />
        <SelectField label="Âge maxi" value={String(value.ages[1])} onChange={(v) => set("ages", [value.ages[0], Number(v)])} options={AGES.map((a) => ({ value: String(a), label: `${String(a)} ans`, disabled: a < value.ages[0] }))} />
      </div>
      <SelectField label="Ordre" value={String(value.order)} onChange={(v) => set("order", Number(v))} options={Array.from({ length: 20 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
      <fieldset className="field">
        <legend className="t12 fw5" style={{ color: "var(--ink-600)", marginBottom: 6 }}>
          Icône
        </legend>
        <div className="row gap-8" role="radiogroup" aria-label="Couleur de l'icône">
          {TONES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={value.tone === t}
              aria-label={t}
              className={`arch a-${t}`}
              style={{ width: 36, height: 42, display: "grid", placeItems: "center", boxShadow: value.tone === t ? "0 0 0 2px var(--teal-600)" : undefined }}
              onClick={() => set("tone", t)}
            >
              <Illustration name="ill-staff" width={26} height={20} style={{ color: "var(--teal-700)" }} />
            </button>
          ))}
        </div>
      </fieldset>
      <SwitchRow checked={value.workshops} onChange={(v) => set("workshops", v)}>
        Proposée dans l'onglet Ateliers
      </SwitchRow>
      <SwitchRow checked={value.free} onChange={(v) => set("free", v)}>
        Gratuite sans compte
      </SwitchRow>
      {category && (
        <>
          <Note tone="mint" icon="users">
            Utilisée par <b>{plural(category.teachersUsing, "professeur")}</b> dans {plural(category.assignments, "affectation")}. Chaque exercice publié est disponible pour tous les professeurs.
          </Note>
          {category.exerciseIds.length > 0 && (
            <div className="col gap-4">
              <span className="t12 fw5 muted">Exercices</span>
              {category.exerciseIds.map((id) => (
                <ExerciseLink key={id} id={id} />
              ))}
            </div>
          )}
        </>
      )}
      <AsyncButton className="wbtn pri" onClick={() => onSave(value)} disabled={!valid}>
        Enregistrer
      </AsyncButton>
      {!value.id && (
        <span className="t11 muted2">
          La catégorie est créée en brouillon. Ses exercices s'ajoutent ensuite depuis l'éditeur. <Link to="/admin/journal">Journal</Link>
        </span>
      )}
    </div>
  );
}
