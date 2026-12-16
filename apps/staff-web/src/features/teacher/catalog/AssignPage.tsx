import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { CategoryDetail, CategorySummary } from "../../../services/api/contracts/catalog";
import type { Tone } from "../../../services/api/contracts/common";
import { AssignRequestSchema, type AssignForm, type AssignRequest } from "../../../services/api/contracts/homework";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { Checkbox, SelectField, TextField } from "../../../ui/components/fields";
import { Icon, Illustration, type IconName } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Card, Note, PageSkeleton, Skeleton, Tag } from "../../../ui/components/primitives";
import { VoiceNote } from "../../../ui/components/VoiceNote";
import { fmt, plural } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";

interface Item {
  type: "category" | "exercise";
  id: string;
  title: string;
  subtitle: string;
  tone: Tone;
  levels: number[];
  version: number;
}

const FORMS: { id: AssignForm; icon: IconName; label: string; detail: string }[] = [
  { id: "homework", icon: "clipboard", label: "Devoir", detail: "Date limite" },
  { id: "live", icon: "bolt", label: "Quiz direct", detail: "En classe" },
  { id: "team", icon: "users", label: "Quiz équipe", detail: "Salon d'équipe" },
  { id: "recording", icon: "mic", label: "Enregistrement", detail: "Audio à rendre" },
  { id: "workshop", icon: "headphones", label: "Atelier", detail: "Conseillé" },
];

const ATTEMPTS = [
  { value: "1-best", label: "1 essai" },
  { value: "2-best", label: "2 · meilleure" },
  { value: "2-last", label: "2 · dernière" },
  { value: "3-best", label: "3 · meilleure" },
  { value: "3-last", label: "3 · dernière" },
] as const;
type AttemptsValue = (typeof ATTEMPTS)[number]["value"];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Valeur d'un champ `datetime-local` (heure locale, sans secondes). */
function toLocalInput(ms: number): string {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}
function fromLocalInput(value: string): number {
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? 0 : t;
}
function roundedHour(ms: number): number {
  const d = new Date(ms);
  d.setMinutes(0, 0, 0);
  return d.getTime() + HOUR;
}

function fromCategory(c: CategoryDetail): Item {
  const published = c.exercises.filter((e) => e.status === "published");
  return {
    type: "category",
    id: c.id,
    title: c.name,
    subtitle: `Catégorie entière · ${plural(published.length, "exercice publié", "exercices publiés")} · tirage selon les points faibles`,
    tone: c.tone,
    levels: [...new Set(published.map((e) => e.level))].sort(),
    version: c.version,
  };
}

function fromExercise(c: CategoryDetail, exerciseId: string): Item | null {
  const e = c.exercises.find((x) => x.id === exerciseId);
  if (!e) return null;
  return { type: "exercise", id: e.id, title: e.title, subtitle: `${c.name} · ${e.detail}`, tone: c.tone, levels: [e.level], version: c.version };
}

/** 8.3 Donner à ma classe : contenu, forme, niveaux, destinataires, dates, consigne. */
export default function AssignPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const classes = useQuery("teacher.classes", {});
  const [items, setItems] = useState<Item[] | null>(null);
  const [picker, setPicker] = useState(false);
  const [levels, setLevels] = useState<number[]>([]);
  const [questionCount, setQuestionCount] = useState(12);
  const [freeze, setFreeze] = useState(false);
  const [form, setForm] = useState<AssignForm>("homework");
  const [classId, setClassId] = useState(params.get("classe") ?? "");
  const [groupId, setGroupId] = useState(params.get("groupe") ?? "");
  const [publishAt, setPublishAt] = useState(() => toLocalInput(roundedHour(Date.now())));
  const [dueAt, setDueAt] = useState(() => toLocalInput(roundedHour(Date.now()) + 3 * DAY + 9 * HOUR));
  const [attempts, setAttempts] = useState<AttemptsValue>("2-best");
  const [scale, setScale] = useState<AssignRequest["scale"]>("stars");
  const [instructions, setInstructions] = useState("");
  const [voiceSec, setVoiceSec] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveClass = classId || classes.data?.[0]?.id || "";
  const cls = useQuery("teacher.class", effectiveClass ? { classId: effectiveClass } : null);

  useEffect(() => {
    let alive = true;
    const categoryIds = params.getAll("categorie");
    const exerciseIds = params.getAll("exercice");
    const within = params.get("dans");
    const load = async () => {
      const loaded: Item[] = [];
      for (const id of categoryIds) {
        try {
          loaded.push(fromCategory(await callApi("catalog.category", { categoryId: id })));
        } catch {
          /* catégorie retirée : ignorée */
        }
      }
      if (within && exerciseIds.length) {
        try {
          const c = await callApi("catalog.category", { categoryId: within });
          for (const id of exerciseIds) {
            const item = fromExercise(c, id);
            if (item) loaded.push(item);
          }
        } catch {
          /* idem */
        }
      }
      if (!alive) return;
      setItems(loaded);
      setLevels([...new Set(loaded.flatMap((i) => i.levels))].sort().slice(0, 2));
    };
    void load();
    return () => {
      alive = false;
    };
  }, [params]);

  if (!items) return <Page title="Donner à ma classe"><PageSkeleton /></Page>;

  const allLevels = [...new Set(items.flatMap((i) => i.levels))].sort();
  const isQuiz = form === "live" || form === "team";
  const group = cls.data?.groups.find((g) => g.id === groupId);
  const audience = group ? group.memberIds.length : (cls.data?.students.length ?? 0);
  const [attemptCount, keep] = attempts.split("-") as [string, "best" | "last"];
  const publishMs = fromLocalInput(publishAt);
  const dueMs = isQuiz ? publishMs + HOUR : fromLocalInput(dueAt);
  const daysOpen = Math.max(0, Math.round((dueMs - publishMs) / DAY));

  const addItem = (item: Item) => {
    if (items.some((i) => i.type === item.type && i.id === item.id)) return;
    if (items.length >= 10) {
      toast.error("10 contenus au maximum par affectation.");
      return;
    }
    setItems([...items, item]);
    if (levels.length === 0) setLevels(item.levels.slice(0, 2));
  };

  async function submit(draft: boolean) {
    setError(null);
    const request = {
      items: items?.map((i) => ({ type: i.type, id: i.id })) ?? [],
      levels: levels.length ? levels : allLevels.slice(0, 1),
      questionCount,
      freeze,
      form,
      classId: effectiveClass,
      groupId: groupId || null,
      publishAt: publishMs,
      dueAt: dueMs,
      attempts: Number(attemptCount),
      keep,
      scale,
      instructions: instructions.trim(),
      voiceInstruction: voiceSec !== null,
      draft,
    };
    const parsed = AssignRequestSchema.safeParse(request);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue?.path[0] === "items" ? "Ajoutez au moins un exercice ou une catégorie." : (issue?.message ?? "Formulaire incomplet."));
      return;
    }
    const result = await callApi("teacher.assign", parsed.data);
    if (result.quizId) {
      toast.success(draft ? "Quiz enregistré en brouillon" : "Quiz programmé");
      void navigate(`/prof/quiz/${result.quizId}`);
    } else {
      toast.success(draft ? "Devoir enregistré en brouillon" : "Devoir programmé");
      void navigate(`/prof/devoirs?classe=${effectiveClass}`);
    }
  }

  const firstItem = items[0];
  const formLabel = FORMS.find((f) => f.id === form)?.label ?? "Devoir";

  return (
    <Page
      title="Donner à ma classe"
      crumb={<Crumbs items={[{ label: "Catalogue", to: "/prof/catalogue" }, { label: "Donner à une classe" }]} />}
      actions={
        <>
          <AsyncButton className="wbtn sec" onClick={() => submit(true)}>
            Enregistrer en brouillon
          </AsyncButton>
          <AsyncButton className="wbtn pri" onClick={() => submit(false)}>
            <Icon name="calendar" size={16} />
            {isQuiz ? "Programmer le quiz" : "Programmer le devoir"}
          </AsyncButton>
        </>
      }
    >
      {error && (
        <div role="alert">
          <Note tone="pink" icon="alert">
            {error}
          </Note>
        </div>
      )}
      <div className="split" style={{ gridTemplateColumns: "1fr 290px", alignItems: "start" }}>
        <div className="col gap-12 min0">
          <Card
            title="1 · Ce que vous donnez"
            actions={
              <button type="button" className="wbtn ghost sm" onClick={() => setPicker(true)}>
                <Icon name="plus" size={16} />
                Ajouter
              </button>
            }
          >
            <div className="col gap-8">
              {items.length === 0 && (
                <button type="button" className="dashed-card" style={{ minHeight: 70 }} onClick={() => setPicker(true)}>
                  <Icon name="plus" size={18} />
                  Choisir un exercice ou une catégorie du catalogue
                </button>
              )}
              {items.map((item) => (
                <div key={`${item.type}-${item.id}`} className="row gap-12" style={{ padding: "8px 12px", borderRadius: 12, background: "var(--ink-100)" }}>
                  <div className={`arch a-${item.tone}`} style={{ width: 32, height: 36, display: "grid", placeItems: "center", flex: "none" }}>
                    <Illustration name="ill-staff" width={24} height={18} style={{ color: "var(--teal-700)" }} />
                  </div>
                  <div className="grow min0">
                    <b className="fw5 t13">{item.title}</b>
                    <div className="t11 muted ell">{item.subtitle}</div>
                  </div>
                  <Tag tone={item.type === "category" ? "lilac" : "info"}>{item.type === "category" ? "Catégorie" : "Exercice"}</Tag>
                  <button type="button" className="ibtn" aria-label={`Retirer ${item.title}`} onClick={() => setItems(items.filter((i) => i !== item))}>
                    <Icon name="close" size={16} />
                  </button>
                </div>
              ))}
            </div>
            {allLevels.length > 0 && (
              <div className="row wrap mt-12 t13" style={{ gap: 28, alignItems: "flex-start" }}>
                <fieldset className="col gap-8">
                  <legend className="t12 muted fw5" style={{ marginBottom: 8 }}>
                    Niveaux retenus
                  </legend>
                  <div className="chips">
                    {allLevels.map((l) => (
                      <button
                        key={l}
                        type="button"
                        className="tag grey"
                        aria-pressed={levels.includes(l)}
                        onClick={() => setLevels(levels.includes(l) ? levels.filter((x) => x !== l) : [...levels, l].sort())}
                      >
                        Niveau {l}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="col gap-4 grow" style={{ minWidth: 220 }}>
                  <span className="t12 muted fw5">
                    Nombre de questions : <b style={{ color: "var(--ink-900)" }}>{questionCount}</b> <span className="muted2">(5 à 20)</span>
                  </span>
                  <input type="range" min={5} max={20} value={questionCount} onChange={(e) => setQuestionCount(Number(e.target.value))} className="range" />
                </label>
              </div>
            )}
            {items.some((i) => i.type === "category") && (
              <div className="mt-8 t12">
                <Checkbox checked={freeze} onChange={setFreeze}>
                  <span>
                    <b className="fw5">Figer la liste</b> (sinon, les exercices publiés plus tard dans la catégorie s'ajoutent)
                  </span>
                </Checkbox>
              </div>
            )}
          </Card>

          <Card title="2 · Sous quelle forme">
            <div className="forms-grid" role="radiogroup" aria-label="Forme">
              {FORMS.map((f) => (
                <label key={f.id} className={`opt ${form === f.id ? "on" : ""}`} style={{ flexDirection: "column", gap: 4, padding: "10px 12px" }}>
                  <input type="radio" name="form" className="sr-only" checked={form === f.id} onChange={() => setForm(f.id)} />
                  <Icon name={f.icon} size={19} style={{ color: "var(--teal-600)" }} />
                  <b className="nw">{f.label}</b>
                  <span>{f.detail}</span>
                </label>
              ))}
            </div>
          </Card>

          <Card title="3 · Pour qui et quand">
            <div className="grid-when">
              <SelectField
                label="Classe"
                value={effectiveClass}
                onChange={(v) => {
                  setClassId(v);
                  setGroupId("");
                }}
                options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
              />
              <SelectField
                label="Destinataires"
                value={groupId}
                onChange={setGroupId}
                options={[
                  { value: "", label: `Toute la classe (${String(cls.data?.students.length ?? 0)})` },
                  ...(cls.data?.groups ?? []).map((g) => ({ value: g.id, label: `${g.name} (${String(g.memberIds.length)})` })),
                ]}
              />
              <TextField label={isQuiz ? "Date du quiz" : "Publication"} type="datetime-local" value={publishAt} onChange={setPublishAt} required />
              {!isQuiz && <TextField label="Échéance" type="datetime-local" value={dueAt} onChange={setDueAt} min={publishAt} required />}
            </div>
            <div className="grid-when mt-12">
              {!isQuiz && <SelectField label="Essais" value={attempts} onChange={setAttempts} options={ATTEMPTS} />}
              <SelectField
                label="Barème"
                value={scale}
                onChange={setScale}
                options={[
                  { value: "stars", label: "Étoiles (sur 5)" },
                  { value: "percent", label: "Pourcentage" },
                  { value: "none", label: "Sans note" },
                ]}
              />
              <div className="span-2 row gap-8" style={{ alignItems: "flex-end" }}>
                <TextField className="grow" label="Consigne affichée avant l'exercice" value={instructions} onChange={setInstructions} maxLength={300} placeholder="Ex. Repère : les deux points de la clé entourent le Fa !" />
                <VoiceNote onChange={setVoiceSec} />
              </div>
            </div>
          </Card>
        </div>

        <div className="col gap-16">
          <div className="wcard" style={{ background: "var(--teal-900)", border: 0, color: "#fff" }}>
            <div className="t11 upper" style={{ letterSpacing: "0.08em", color: "var(--mint-300)" }}>
              Ce que reçoit l'élève
            </div>
            <div className="serif-title" style={{ marginTop: 10 }}>
              {formLabel} · {firstItem ? firstItem.title : "…"}
            </div>
            <ul className="col gap-8 mt-16 t13" style={{ color: "#cfe9e5" }}>
              <li className="row gap-8">
                <Icon name="clipboard" size={16} />
                {questionCount} questions{levels.length ? `, niveau${levels.length > 1 ? "x" : ""} ${levels.join(" et ")}` : ""}
              </li>
              <li className="row gap-8">
                <Icon name="users" size={16} />
                {group ? `${plural(audience, "élève")} du groupe` : `${plural(audience, "élève")} de la classe`}
              </li>
              <li className="row gap-8">
                <Icon name="clock" size={16} />
                {isQuiz ? `Le ${fmt.dateTime(publishMs)}` : `${plural(daysOpen, "jour")} pour le faire`}
              </li>
              {!isQuiz && (
                <li className="row gap-8">
                  <Icon name="replay" size={16} />
                  {attemptCount === "1" ? "1 essai" : `${attemptCount} essais, ${keep === "best" ? "meilleure" : "dernière"} note gardée`}
                </li>
              )}
              <li className="row gap-8">
                <Icon name="mic" size={16} />
                {instructions.trim() && voiceSec ? "Consigne écrite + vocale" : voiceSec ? "Consigne vocale" : instructions.trim() ? "Consigne écrite" : "Sans consigne"}
              </li>
            </ul>
          </div>
          <Note tone="mint" icon="info">
            Les réglages ne modifient pas le catalogue. Si l'administrateur publie une nouvelle version d'un exercice, vos élèves gardent la <b>version figée</b> au
            moment de l'affectation{firstItem ? ` (ici v${String(firstItem.version)})` : ""} jusqu'à l'échéance.
          </Note>
          <Note tone="sand" icon="bell">
            À la publication : notification {audience ? `aux ${String(audience)} élèves` : "aux élèves"}. La veille de l'échéance : rappel à l'enfant et e-mail au parent.
          </Note>
        </div>
      </div>
      {picker && <ContentPicker onClose={() => setPicker(false)} onAdd={addItem} />}
    </Page>
  );
}

function ContentPicker({ onClose, onAdd }: { onClose: () => void; onAdd: (item: Item) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery("catalog.categories", query.trim() ? { query: query.trim() } : {});
  const detail = useQuery("catalog.category", open ? { categoryId: open } : null);

  return (
    <Modal title="Ajouter du contenu" subtitle="Une catégorie entière ou un exercice précis du catalogue" onClose={onClose} width={620}>
      <div className="input pill" style={{ marginBottom: 12 }}>
        <Icon name="search" size={16} />
        <input type="search" data-autofocus placeholder="Chercher…" aria-label="Chercher dans le catalogue" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
      </div>
      <div className="col gap-4" style={{ maxHeight: 420, overflowY: "auto" }}>
        {!list.data && <Skeleton height={200} />}
        {list.data?.map((c: CategorySummary) => (
          <div key={c.id} className="list-row" style={{ flexWrap: "wrap" }}>
            <div className="grow min0">
              <b className="fw5 t13">{c.name}</b>
              <div className="t11 muted">
                {c.themeName} · {plural(c.exerciseCount, "exercice")}
              </div>
            </div>
            <button type="button" className="wbtn ghost sm" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
              Exercices
              <Icon name={open === c.id ? "up" : "down"} size={14} />
            </button>
            <AsyncButton
              className="wbtn soft sm"
              onClick={async () => {
                onAdd(fromCategory(await callApi("catalog.category", { categoryId: c.id })));
                toast.success(`« ${c.name} » ajoutée`);
              }}
            >
              Toute la catégorie
            </AsyncButton>
            {open === c.id && (
              <div className="col gap-4 w-full" style={{ paddingLeft: 12, marginTop: 6 }}>
                {!detail.data && <Skeleton height={60} />}
                {detail.data?.exercises
                  .filter((e) => e.status === "published")
                  .map((e) => (
                    <div key={e.id} className="row gap-8 t12">
                      <Tag tone="grey">Niv. {e.level}</Tag>
                      <span className="grow">{e.title}</span>
                      <button
                        type="button"
                        className="wbtn ghost sm"
                        onClick={() => {
                          const item = detail.data ? fromExercise(detail.data, e.id) : null;
                          if (item) {
                            onAdd(item);
                            toast.success(`« ${e.title} » ajouté`);
                          }
                        }}
                      >
                        <Icon name="plus" size={14} />
                        Ajouter
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="row mt-12" style={{ justifyContent: "flex-end" }}>
        <Link to="/prof/catalogue" className="link t12">
          Parcourir le catalogue complet
        </Link>
      </div>
    </Modal>
  );
}
