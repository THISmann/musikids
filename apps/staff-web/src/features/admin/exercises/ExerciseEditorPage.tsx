import { useState } from "react";
import { useParams } from "react-router";
import { ExerciseParamsSchema, ExerciseSaveSchema, type AdminExercise, type ExerciseParams, type NamingParams } from "../../../services/api/contracts/admin";
import type { PreviewSpec } from "../../../services/api/contracts/catalog";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { SelectField, TextArea, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { PhonePreview } from "../../../ui/components/PhonePreview";
import { ErrorState, Note, PageSkeleton, Seg, SwitchRow, Tag } from "../../../ui/components/primitives";
import { fmt } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";
import { parseNote } from "@musikids/music-core/music/notes";
import { Staff } from "@musikids/music-core/react/Staff";
import { DictationEditor } from "./DictationEditor";
import { frenchName, LETTERS } from "./melody";

const RANGE_NOTES = [2, 3, 4, 5, 6].flatMap((o) => Array.from(LETTERS, (l) => l).map((l) => `${l}${String(o)}`));

type Tab = "form" | "json" | "versions" | "usage";

/** 11.2 Exercice paramétrique ; 11.3 exercice saisi à la main (dictée). */
export default function ExerciseEditorPage() {
  const { exerciseId = "" } = useParams();
  const query = useQuery("admin.exercise", { exerciseId });
  if (query.error) return <Page title="Exercice"><ErrorState message="Exercice introuvable." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Exercice"><PageSkeleton /></Page>;
  return <ExerciseEditor key={`${query.data.id}-${String(query.data.version)}-${String(query.data.draftVersion)}`} exercise={query.data} onSaved={query.setData} />;
}

function previewFor(exercise: AdminExercise, params: ExerciseParams | null): PreviewSpec {
  if (params?.mode !== "parametric") return exercise.preview;
  const levelId = params.clef === "bass" ? `bass-${String(Math.min(exercise.level, 3))}` : `treble-${String(Math.min(exercise.level, 4))}`;
  return { kind: "naming", levelId, count: Math.min(8, Math.max(3, params.notesPerStaff)) };
}

function ExerciseEditor({ exercise, onSaved }: { exercise: AdminExercise; onSaved: (e: AdminExercise) => void }) {
  const [title, setTitle] = useState(exercise.title);
  const [params, setParams] = useState<ExerciseParams | null>(exercise.params);
  const [tab, setTab] = useState<Tab>(exercise.params ? "form" : "json");
  const dirty = title !== exercise.title || JSON.stringify(params) !== JSON.stringify(exercise.params);
  const nextVersion = (exercise.version ?? 0) + 1;

  async function save(publish: boolean) {
    if (!params) return;
    const parsed = ExerciseSaveSchema.safeParse({ exerciseId: exercise.id, title, params, publish });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Paramètres invalides");
      return;
    }
    onSaved(await callApi("admin.exercise.save", parsed.data));
    toast.success(publish ? `Version ${String(nextVersion)} publiée : disponible pour tous les professeurs` : "Brouillon enregistré");
  }

  const statusTag = exercise.version ? (
    exercise.draftVersion ? (
      <Tag tone="warn">
        Publié v{exercise.version} · brouillon v{exercise.draftVersion}
      </Tag>
    ) : (
      <Tag tone="ok">Publié v{exercise.version}</Tag>
    )
  ) : (
    <Tag tone="warn">Brouillon</Tag>
  );

  return (
    <Page
      title={title || exercise.title}
      crumb={<Crumbs items={[{ label: "Exercices", to: "/admin/exercices" }, { label: exercise.themeName, to: "/admin/exercices" }, { label: exercise.categoryName }]} />}
      actions={
        <>
          {dirty ? <Tag tone="info">Modifications non enregistrées</Tag> : statusTag}
          <AsyncButton className="wbtn sec" onClick={() => save(false)} disabled={!params || !dirty}>
            Enregistrer
          </AsyncButton>
          <AsyncButton className="wbtn pri" onClick={() => save(true)} disabled={!params}>
            Publier la v{nextVersion}
          </AsyncButton>
        </>
      }
    >
      <div className="wtabs" role="tablist" aria-label="Sections de l'exercice">
        {(
          [
            ["form", "Formulaire"],
            ["json", "JSON"],
            ["versions", `Versions · ${String(exercise.versions.length)}`],
            ["usage", "Utilisation"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)} disabled={id === "form" && !params}>
            {label}
          </button>
        ))}
      </div>

      {tab === "form" && params?.mode === "parametric" && (
        <div className="exercise-editor">
          <NamingForm exercise={exercise} title={title} onTitle={setTitle} params={params} onChange={setParams} />
          <div className="sim">
            <PhonePreview spec={previewFor(exercise, params)} title="Aperçu" badge={<Tag tone="info">Exemple généré</Tag>} />
          </div>
        </div>
      )}
      {tab === "form" && params?.mode === "manual" && <DictationEditor title={title} onTitle={setTitle} params={params} onChange={setParams} />}
      {tab === "json" && <JsonTab params={params} onApply={setParams} preview={exercise.preview} />}
      {tab === "versions" && <VersionsTab exercise={exercise} />}
      {tab === "usage" && <UsageTab exercise={exercise} />}
    </Page>
  );
}

function NamingForm({ exercise, title, onTitle, params, onChange }: { exercise: AdminExercise; title: string; onTitle: (t: string) => void; params: NamingParams; onChange: (p: NamingParams) => void }) {
  const set = <K extends keyof NamingParams>(key: K, value: NamingParams[K]) => onChange({ ...params, [key]: value });
  const rank = (n: string) => Number(n.charAt(1)) * 7 + LETTERS.indexOf(n.charAt(0));
  const clef = params.clef === "bass" ? "bass" : "treble";
  const rangeError = rank(params.low) >= rank(params.high) ? "La note la plus grave doit précéder la plus aiguë" : null;
  return (
    <div className="col gap-16 min0">
      <div className="wcard">
        <div className="form-grid-3">
          <TextField label="Titre" value={title} onChange={onTitle} maxLength={80} className="span-3" />
          <TextField label="Type d'exercice" value={exercise.type} onChange={() => undefined} readOnly icon="lock" className="mono" />
          <div className="field">
            <span className="t12 fw5" style={{ color: "var(--ink-600)" }}>
              Clé
            </span>
            <Seg
              label="Clé"
              value={params.clef}
              onChange={(v) => set("clef", v)}
              options={[
                { value: "treble", label: "Sol" },
                { value: "bass", label: "Fa" },
                { value: "mixed", label: "Mixte" },
              ]}
            />
          </div>
          <TextField label="Niveau" value={`${String(exercise.level)} · ${exercise.levelLabel}`} onChange={() => undefined} readOnly />
        </div>
      </div>
      <div className="wcard">
        <div className="range-grid">
          <div className="col gap-8">
            <span className="t12 muted fw5">Tessiture</span>
            <div style={{ maxWidth: 320 }}>
              <Staff
                clef={clef}
                label={`Tessiture de ${frenchName(params.low)} à ${frenchName(params.high)}`}
                notes={[
                  { note: parseNote(params.low), color: "var(--teal-600)" },
                  { note: parseNote(params.high), color: "var(--teal-600)" },
                ]}
              />
            </div>
            <div className="row gap-8">
              <SelectField label={<span className="sr-only">Note la plus grave</span>} value={params.low} onChange={(v) => set("low", v)} options={RANGE_NOTES.map((n) => ({ value: n, label: frenchName(n) }))} style={{ width: 110 }} />
              <span className="muted" aria-hidden="true">
                →
              </span>
              <SelectField label={<span className="sr-only">Note la plus aiguë</span>} value={params.high} onChange={(v) => set("high", v)} options={RANGE_NOTES.map((n) => ({ value: n, label: frenchName(n) }))} style={{ width: 110 }} />
            </div>
            {rangeError && (
              <span className="error t12" role="alert">
                {rangeError}
              </span>
            )}
          </div>
          <div className="grid2" style={{ gap: "14px 18px" }}>
            <SelectField label="Notes par portée" value={String(params.notesPerStaff)} onChange={(v) => set("notesPerStaff", Number(v))} options={[3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: String(n) }))} />
            <div className="field">
              <span className="t12 fw5" style={{ color: "var(--ink-600)" }}>
                Valeur des notes
              </span>
              <Seg
                label="Valeur des notes"
                value={params.value}
                onChange={(v) => set("value", v)}
                options={[
                  { value: "quarter", label: "Noires" },
                  { value: "whole", label: "Rondes" },
                ]}
              />
            </div>
            <SelectField label="Questions (portées)" value={String(params.questions)} onChange={(v) => set("questions", Number(v))} options={Array.from({ length: 17 }, (_, i) => ({ value: String(i + 4), label: String(i + 4) }))} />
            <SelectField
              label="Notation"
              value={params.naming}
              onChange={(v) => set("naming", v)}
              options={[
                { value: "student", label: "Selon l'élève" },
                { value: "latin", label: "Do Ré Mi" },
                { value: "letters", label: "C D E" },
              ]}
            />
          </div>
        </div>
      </div>
      <div className="wcard">
        <div className="row wrap" style={{ gap: 24, alignItems: "flex-start" }}>
          <fieldset className="col gap-8 grow min0">
            <legend className="t12 muted fw5" style={{ marginBottom: 8 }}>
              Génération des portées
            </legend>
            <label className="opt" style={{ padding: "8px 12px" }}>
              <input type="radio" className="radio" name="generation" checked={params.generation === "auto"} onChange={() => set("generation", "auto")} />
              <div>
                <b>Automatique</b>
                <span>Notes les moins maîtrisées d'abord, sans répétition</span>
              </div>
            </label>
            <label className="opt" style={{ padding: "8px 12px" }}>
              <input type="radio" className="radio" name="generation" checked={params.generation === "manual"} onChange={() => set("generation", "manual")} />
              <div>
                <b>Saisie à la main</b>
                <span>Mêmes portées pour tous les élèves</span>
              </div>
            </label>
          </fieldset>
          <div className="col gap-12" style={{ width: 240, paddingTop: 24 }}>
            <SwitchRow checked={params.listen} onChange={(v) => set("listen", v)}>
              Bouton « Écouter »
            </SwitchRow>
            <SwitchRow checked={params.hint} onChange={(v) => set("hint", v)}>
              Astuce après une erreur
            </SwitchRow>
            <SwitchRow checked={params.adaptive} onChange={(v) => set("adaptive", v)}>
              Difficulté adaptative
            </SwitchRow>
          </div>
        </div>
      </div>
    </div>
  );
}

function JsonTab({ params, onApply, preview }: { params: ExerciseParams | null; onApply: (p: ExerciseParams) => void; preview: PreviewSpec }) {
  const [text, setText] = useState(() => JSON.stringify(params ?? preview, null, 2));
  const [error, setError] = useState<string | null>(null);
  if (!params) {
    return (
      <div className="col gap-12">
        <Note tone="sand" icon="info">
          Ce type d'exercice n'a pas encore d'éditeur dédié : il se règle par son générateur. Configuration de l'aperçu, en lecture seule :
        </Note>
        <pre className="wcard mono t12" style={{ whiteSpace: "pre-wrap", margin: 0 }}>
          {text}
        </pre>
      </div>
    );
  }
  const apply = () => {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      setError("JSON illisible");
      return;
    }
    const parsed = ExerciseParamsSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue ? `${issue.path.join(".") || "racine"} : ${issue.message}` : "Paramètres invalides");
      return;
    }
    if (parsed.data.mode !== params.mode) {
      setError("Le type d'exercice ne peut pas changer");
      return;
    }
    setError(null);
    onApply(parsed.data);
    toast.success("Paramètres appliqués au brouillon");
  };
  return (
    <div className="wcard col gap-12">
      <TextArea label="Paramètres (JSON)" value={text} onChange={setText} code rows={18} error={error} maxLength={6000} />
      <div className="row gap-8">
        <span className="t11 muted2 grow">Le JSON est validé avant d'être appliqué ; rien n'est exécuté.</span>
        <button type="button" className="wbtn sec" onClick={() => setText(JSON.stringify(params, null, 2))}>
          Réinitialiser
        </button>
        <button type="button" className="wbtn pri" onClick={apply}>
          Appliquer
        </button>
      </div>
    </div>
  );
}

function VersionsTab({ exercise }: { exercise: AdminExercise }) {
  return (
    <div className="wcard flush">
      <table className="tbl">
        <thead>
          <tr>
            <th>Version</th>
            <th>Date</th>
            <th>Auteur</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {exercise.draftVersion && (
            <tr>
              <td>
                <Tag tone="warn">v{exercise.draftVersion} · brouillon</Tag>
              </td>
              <td className="muted" colSpan={3}>
                Non publiée
              </td>
            </tr>
          )}
          {exercise.versions.map((v) => (
            <tr key={v.version}>
              <td className="fw5">v{v.version}</td>
              <td className="t12">{fmt.dateTime(v.at)}</td>
              <td className="t12">{v.by}</td>
              <td className="t12 muted">{v.note}</td>
            </tr>
          ))}
          {exercise.versions.length === 0 && !exercise.draftVersion && (
            <tr>
              <td colSpan={4} className="muted center">
                Jamais publié.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function UsageTab({ exercise }: { exercise: AdminExercise }) {
  return (
    <div className="kpis">
      {exercise.usage.map((u) => (
        <div key={u.label} className="kpi" style={{ background: "#fff", border: "1px solid var(--card-line)" }}>
          <div className="k-ic">
            <Icon name="chart" size={19} />
          </div>
          <div className="col">
            <b>{u.count.toLocaleString("fr-FR")}</b>
            <span>{u.label}</span>
          </div>
        </div>
      ))}
    </div>
  );
}