import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { useParams } from "react-router";
import { CourseUpdateSchema, type Activity, type ActivityKind, type Course, type RichBlock } from "../../../services/api/contracts/admin";
import { audio } from "../../../services/audio/audio";
import { callApi, useQuery } from "../../../services/useApi";
import { confirmAction, toast } from "../../../ui/components/feedback";
import { TextArea, TextField } from "../../../ui/components/fields";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { Menu } from "../../../ui/components/Menu";
import { Modal } from "../../../ui/components/Modal";
import { ErrorState, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { VoiceNote } from "../../../ui/components/VoiceNote";
import { since } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";
import { abcEvents, parseAbc } from "./abc";
import { AbcScoreView } from "./AbcScoreView";
import { ACTIVITY_KINDS } from "./courseUi";

const MAX_ACTIVITIES = 12;
const MAX_BLOCKS = 30;
const SAVE_DELAY_MS = 800;
type SaveState = "saved" | "pending" | "saving" | "invalid" | "error";

const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

/** 10.3 Éditeur de cours : activités, blocs structurés (titre, texte, partition ABC, voix off), aperçu élève. */
export default function CourseEditorPage() {
  const { courseId = "" } = useParams();
  const query = useQuery("admin.course", { courseId });
  if (query.error) return <Page title="Cours"><ErrorState message="Cours introuvable." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Cours"><PageSkeleton /></Page>;
  return <CourseEditor key={query.data.id} course={query.data} />;
}

function CourseEditor({ course }: { course: Course }) {
  const [activities, setActivities] = useState(course.activities);
  const [selectedId, setSelectedId] = useState(course.activities[0]?.id ?? null);
  const [version, setVersion] = useState(0);
  const [save, setSave] = useState<{ state: SaveState; at: number; message?: string }>({ state: "saved", at: course.savedAt });
  const [fullscreen, setFullscreen] = useState(false);
  const [recording, setRecording] = useState(false);
  const selectedIndex = Math.max(0, activities.findIndex((a) => a.id === selectedId));
  const selected = activities[selectedIndex];

  const edit = (next: Activity[]) => {
    setActivities(next);
    setVersion((v) => v + 1);
    setSave((s) => ({ ...s, state: "pending" }));
  };
  const editSelected = (patch: Partial<Activity>) => {
    if (!selected) return;
    edit(activities.map((a) => (a.id === selected.id ? { ...a, ...patch } : a)));
  };
  const editBlocks = (blocks: RichBlock[]) => editSelected({ blocks });

  useEffect(() => {
    if (version === 0) return undefined;
    const timer = setTimeout(() => {
      const parsed = CourseUpdateSchema.safeParse({ courseId: course.id, activities });
      if (!parsed.success) {
        setSave((s) => ({ ...s, state: "invalid", message: parsed.error.issues[0]?.message ?? "Contenu invalide" }));
        return;
      }
      setSave((s) => ({ ...s, state: "saving" }));
      callApi("admin.course.update", parsed.data).then(
        (saved) => setSave({ state: "saved", at: saved.savedAt }),
        (e: unknown) => {
          setSave((s) => ({ ...s, state: "error" }));
          toast.error(e);
        },
      );
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [version, activities, course.id]);

  const addActivity = (kind: ActivityKind) => {
    const meta = ACTIVITY_KINDS[kind];
    const activity: Activity = { id: newId("act"), kind, title: meta.label, subtitle: meta.hint, blocks: [{ type: "heading", text: course.title }] };
    edit([...activities, activity]);
    setSelectedId(activity.id);
  };

  const removeActivity = async () => {
    if (!selected) return;
    if (!(await confirmAction({ title: `Supprimer l'activité « ${selected.title} » ?`, message: "Son contenu sera retiré du cours.", confirmLabel: "Supprimer", danger: true }))) return;
    const next = activities.filter((a) => a.id !== selected.id);
    edit(next);
    setSelectedId(next[Math.max(0, selectedIndex - 1)]?.id ?? null);
  };

  const moveActivity = (from: number, to: number) => {
    if (from === to || to < 0 || to >= activities.length) return;
    const next = [...activities];
    const [item] = next.splice(from, 1);
    if (item) next.splice(to, 0, item);
    edit(next);
  };

  const addBlock = (block: RichBlock) => {
    if (!selected || selected.blocks.length >= MAX_BLOCKS) return;
    editBlocks([...selected.blocks, block]);
  };

  const saveTag =
    save.state === "saved" ? (
      <Tag tone="grey">Enregistré {since(save.at)}</Tag>
    ) : save.state === "invalid" ? (
      <Tag tone="err" icon="alert">
        Non enregistré : {save.message}
      </Tag>
    ) : save.state === "error" ? (
      <Tag tone="err">Échec de l'enregistrement</Tag>
    ) : (
      <Tag tone="info">Enregistrement…</Tag>
    );

  return (
    <Page
      title={course.title}
      crumb={<Crumbs items={[{ label: "Cours", to: "/admin/cours" }, { label: course.roadmapName, to: `/admin/feuilles-de-route/${course.roadmapId}` }, { label: `Étape ${String(course.step)}` }]} />}
      actions={
        <>
          <span aria-live="polite">{saveTag}</span>
          <button type="button" className="wbtn sec" onClick={() => setFullscreen(true)} disabled={!selected}>
            <Icon name="eye" size={16} />
            Aperçu plein écran
          </button>
        </>
      }
    >
      <div className="course-editor">
        <div className="wcard col gap-8" style={{ padding: "14px 12px" }}>
          <b className="fw6 t13" style={{ padding: "0 2px 4px" }}>
            Activités du cours
          </b>
          <ol className="col gap-8" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {activities.map((a, i) => (
              <ActivityRow key={a.id} activity={a} index={i} selected={a.id === selected?.id} onSelect={() => setSelectedId(a.id)} onMove={moveActivity} />
            ))}
          </ol>
          <Menu
            label="Ajouter une activité"
            triggerClassName="wbtn soft sm"
            align="left"
            trigger={
              <>
                <Icon name="plus" size={16} />
                Ajouter une activité
              </>
            }
            entries={
              activities.length >= MAX_ACTIVITIES
                ? [{ kind: "note", text: `${String(MAX_ACTIVITIES)} activités au maximum` }]
                : (Object.keys(ACTIVITY_KINDS) as ActivityKind[]).map((k) => ({ label: ACTIVITY_KINDS[k].label, icon: ACTIVITY_KINDS[k].icon, onSelect: () => addActivity(k) }))
            }
          />
          {activities[0] && activities[0].kind !== "listen" && (
            <Note tone="sand" icon="headphones">
              Le cours devrait commencer par une écoute (« le son avant le signe »).
            </Note>
          )}
          <div className="t11 muted2" style={{ marginTop: "auto" }}>
            Le cours précède le quiz d'étape. Glisser-déposer pour réordonner.
          </div>
        </div>

        {selected ? (
          <div className="wcard col" style={{ padding: 0, overflow: "hidden" }}>
            <div className="row gap-4 wrap" role="toolbar" aria-label="Ajouter un bloc" style={{ padding: "8px 12px", borderBottom: "1px solid var(--ink-100)", background: "#FAFCFC" }}>
              <button type="button" className="ibtn" title="Titre" aria-label="Ajouter un titre" onClick={() => addBlock({ type: "heading", text: "" })}>
                <b className="t12">H2</b>
              </button>
              <button type="button" className="ibtn" title="Paragraphe" aria-label="Ajouter un paragraphe" onClick={() => addBlock({ type: "paragraph", text: "" })}>
                <Icon name="text" size={18} />
              </button>
              <span aria-hidden="true" style={{ width: 1, height: 20, background: "var(--ink-300)", margin: "0 6px" }} />
              <button type="button" className="ibtn" title="Partition" aria-label="Ajouter une partition" onClick={() => addBlock({ type: "score", abc: "X:1  M:4/4  L:1/4  K:C  | C D E F | G4 |", tempo: 72 })}>
                <Icon name="music" size={18} />
              </button>
              <button type="button" className="ibtn" title="Voix off" aria-label="Enregistrer une voix off" onClick={() => setRecording(true)}>
                <Icon name="speaker" size={18} />
              </button>
              <span className="grow" />
              <span className="t11 muted2">
                {ACTIVITY_KINDS[selected.kind].label} · activité {selectedIndex + 1} sur {activities.length}
              </span>
            </div>
            <div className="col gap-16" style={{ padding: "14px 22px 20px" }}>
              <div className="grid2" style={{ gap: 12 }}>
                <TextField label="Nom de l'activité" value={selected.title} onChange={(title) => editSelected({ title })} maxLength={60} />
                <TextField label="Sous-titre" value={selected.subtitle} onChange={(subtitle) => editSelected({ subtitle })} maxLength={80} />
              </div>
              {selected.blocks.map((b, i) => (
                <BlockEditor
                  key={`${selected.id}-${String(i)}`}
                  block={b}
                  index={i}
                  count={selected.blocks.length}
                  onChange={(next) => editBlocks(selected.blocks.map((x, k) => (k === i ? next : x)))}
                  onRemove={() => editBlocks(selected.blocks.filter((_, k) => k !== i))}
                  onMove={(to) => {
                    const next = [...selected.blocks];
                    const [item] = next.splice(i, 1);
                    if (item) next.splice(to, 0, item);
                    editBlocks(next);
                  }}
                />
              ))}
              {selected.blocks.length === 0 && <div className="t13 muted center">Activité vide : ajoutez un bloc avec la barre d'outils.</div>}
              <div className="row">
                <button type="button" className="wbtn danger sm ml-auto" onClick={() => void removeActivity()} disabled={activities.length <= 1}>
                  <Icon name="trash" size={16} />
                  Supprimer l'activité
                </button>
              </div>
            </div>
          </div>
        ) : (
          <Note tone="sand">Ce cours n'a pas encore d'activité.</Note>
        )}

        <div className="sim" style={{ padding: "16px 12px" }}>
          <div className="row between w-full">
            <b className="fw5 t12">Aperçu élève</b>
            <span className="t11 muted">identique à l'app</span>
          </div>
          {selected && <CoursePhone course={course} activity={selected} index={selectedIndex} count={activities.length} />}
        </div>
      </div>

      {fullscreen && selected && (
        <Modal title="Aperçu élève" subtitle={`${course.roadmapName} · étape ${String(course.step)}`} onClose={() => setFullscreen(false)} width={520}>
          <div className="col gap-12" style={{ alignItems: "center" }}>
            <CoursePhone course={course} activity={selected} index={selectedIndex} count={activities.length} large />
            <div className="row gap-8">
              <button type="button" className="wbtn sec sm" disabled={selectedIndex === 0} onClick={() => setSelectedId(activities[selectedIndex - 1]?.id ?? null)}>
                Activité précédente
              </button>
              <button type="button" className="wbtn sec sm" disabled={selectedIndex >= activities.length - 1} onClick={() => setSelectedId(activities[selectedIndex + 1]?.id ?? null)}>
                Activité suivante
              </button>
            </div>
          </div>
        </Modal>
      )}
      {recording && (
        <VoiceBlockModal
          onClose={() => setRecording(false)}
          onAdd={(label, seconds) => {
            addBlock({ type: "voice", label, file: `voix-${crypto.randomUUID().slice(0, 6)}.webm`, seconds });
            setRecording(false);
          }}
        />
      )}
    </Page>
  );
}

function ActivityRow({ activity, index, selected, onSelect, onMove }: { activity: Activity; index: number; selected: boolean; onSelect: () => void; onMove: (from: number, to: number) => void }) {
  const meta = ACTIVITY_KINDS[activity.kind];
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const from = Number(e.dataTransfer.getData("text/plain"));
    if (!Number.isNaN(from)) onMove(from, index);
  };
  return (
    <li draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", String(index))} onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <button
        type="button"
        className="row gap-8 w-full"
        aria-pressed={selected}
        onClick={onSelect}
        style={{ padding: "9px 10px", borderRadius: 12, textAlign: "left", background: selected ? "var(--mint-100)" : "#fff", border: `1.3px solid ${selected ? "var(--teal-600)" : "var(--ink-100)"}` }}
      >
        <Icon name="grip" size={14} style={{ color: "#9AA5A5", cursor: "grab" }} />
        <span className="arch a-mint" style={{ width: 30, height: 30, display: "grid", placeItems: "center", flex: "none" }}>
          <Icon name={meta.icon} size={16} style={{ color: "var(--teal-700)" }} />
        </span>
        <span className="grow min0">
          <b className="fw5 t12 ell" style={{ display: "block" }}>
            {index + 1}. {activity.title}
          </b>
          <span className="t11 muted ell" style={{ display: "block" }}>
            {activity.subtitle}
          </span>
        </span>
      </button>
    </li>
  );
}

interface BlockEditorProps {
  block: RichBlock;
  index: number;
  count: number;
  onChange: (block: RichBlock) => void;
  onRemove: () => void;
  onMove: (to: number) => void;
}

function BlockEditor({ block, index, count, onChange, onRemove, onMove }: BlockEditorProps) {
  const labels: Record<RichBlock["type"], string> = { heading: "Titre", paragraph: "Paragraphe", score: "Bloc partition", voice: "Voix off" };
  const tools = (
    <div className="row gap-4">
      <button type="button" className="ibtn" aria-label={`Monter le bloc ${String(index + 1)}`} disabled={index === 0} onClick={() => onMove(index - 1)}>
        <Icon name="up" size={14} />
      </button>
      <button type="button" className="ibtn" aria-label={`Descendre le bloc ${String(index + 1)}`} disabled={index === count - 1} onClick={() => onMove(index + 1)}>
        <Icon name="down" size={14} />
      </button>
      <button type="button" className="ibtn" aria-label={`Supprimer le bloc ${String(index + 1)}`} onClick={onRemove}>
        <Icon name="trash" size={14} />
      </button>
    </div>
  );

  if (block.type === "heading" || block.type === "paragraph") {
    return (
      <div className="block-edit">
        <div className="row between">
          <span className="t11 muted upper">{labels[block.type]}</span>
          {tools}
        </div>
        {block.type === "heading" ? (
          <TextField label={<span className="sr-only">Titre</span>} value={block.text} onChange={(text) => onChange({ ...block, text })} maxLength={120} className="block-heading" placeholder="Titre" />
        ) : (
          <TextArea label={<span className="sr-only">Paragraphe</span>} value={block.text} onChange={(text) => onChange({ ...block, text })} maxLength={2000} rows={3} placeholder="Texte du cours" />
        )}
      </div>
    );
  }
  if (block.type === "voice") {
    return (
      <div className="block-edit row gap-12" style={{ background: "var(--ink-100)", border: 0 }}>
        <Icon name="speaker" size={18} style={{ color: "var(--teal-600)" }} />
        <input className="grow inline-input" value={block.label} maxLength={120} aria-label="Légende de la voix off" onChange={(e) => onChange({ ...block, label: e.target.value })} />
        <span className="t11 muted nw">
          {Math.floor(block.seconds / 60)}:{String(block.seconds % 60).padStart(2, "0")} · {block.file}
        </span>
        {tools}
      </div>
    );
  }
  return <ScoreBlockEditor block={block} onChange={onChange} tools={tools} />;
}

function ScoreBlockEditor({ block, onChange, tools }: { block: Extract<RichBlock, { type: "score" }>; onChange: (b: RichBlock) => void; tools: ReactNode }) {
  const score = useMemo(() => parseAbc(block.abc), [block.abc]);
  return (
    <div className="block-edit score-block">
      <div className="row between">
        <b className="fw5 t12 row gap-8">
          <Icon name="music" size={16} style={{ color: "var(--teal-600)" }} />
          Bloc partition
        </b>
        {tools}
      </div>
      <TextField label="Saisie ABC" value={block.abc} onChange={(abc) => onChange({ ...block, abc })} maxLength={500} className="mono" spellCheck={false} hint={score.unknown > 0 ? `${String(score.unknown)} signe(s) non reconnu(s) ignoré(s)` : "Notes A-G (a-g à l'octave), durées 2, 4, /2 ; z = silence ; | = barre."} />
      <div className="mt-8" style={{ paddingLeft: 4, overflowX: "auto" }}>
        <AbcScoreView score={score} label="Aperçu de la partition" width={520} />
      </div>
      <div className="row gap-8 mt-8 wrap">
        <button type="button" className="wbtn soft sm" onClick={() => void audio.playBeats(abcEvents(score), block.tempo)}>
          <Icon name="play" size={16} />
          Écouter
        </button>
        <label className="row gap-8 t11 muted">
          Tempo
          <input type="number" className="num-input" min={40} max={200} value={block.tempo} onChange={(e) => onChange({ ...block, tempo: Math.min(200, Math.max(40, Number(e.target.value) || 72)) })} />
        </label>
        <span className="t11 muted">piano · surlignage note par note dans l'app</span>
      </div>
    </div>
  );
}

function CoursePhone({ course, activity, index, count, large = false }: { course: Course; activity: Activity; index: number; count: number; large?: boolean }) {
  return (
    <div className="phone" style={large ? { width: 340 } : undefined}>
      <div className="ph-top">
        <i />
      </div>
      <div className="ph-body course-phone">
        <div className="row gap-8">
          <Icon name="close" size={16} />
          <span className="bar grow" style={{ width: "auto" }}>
            <i style={{ width: `${String(((index + 1) / Math.max(1, count)) * 100)}%` }} />
          </span>
          <span className="t11 muted">
            {index + 1}/{count}
          </span>
        </div>
        <span className="chip-soft t11">Étape {course.step} · le cours</span>
        {activity.blocks.map((b, i) => {
          if (b.type === "heading") return <h4 key={i}>{b.text}</h4>;
          if (b.type === "paragraph") return <p key={i}>{b.text}</p>;
          if (b.type === "voice")
            return (
              <div key={i} className="row gap-8 t11" style={{ padding: "8px 10px", borderRadius: 10, background: "var(--mint-100)" }}>
                <Icon name="speaker" size={14} style={{ color: "var(--teal-600)" }} />
                {b.label}
              </div>
            );
          const score = parseAbc(b.abc);
          return (
            <div key={i} className="col gap-8">
              <div style={{ background: "#fff", borderRadius: 12, padding: 6 }}>
                <AbcScoreView score={score} label="Partition" width={300} />
              </div>
              <button type="button" className="wbtn soft sm" onClick={() => void audio.playBeats(abcEvents(score), b.tempo)}>
                <Icon name="play" size={14} />
                Écouter et compter avec moi
              </button>
            </div>
          );
        })}
        <div className="row gap-8" style={{ marginTop: "auto" }}>
          <Illustration name="mascot" width={30} height={36} style={{ color: "var(--teal-600)", flex: "none" }} />
          <span className="t11 muted">{activity.subtitle}</span>
        </div>
        <div className="row gap-8">
          <span className="wbtn sec sm" aria-hidden="true">
            Retour
          </span>
          <span className="wbtn pri sm grow" aria-hidden="true">
            {index >= count - 1 ? "Je passe le quiz" : "Suivant"}
          </span>
        </div>
      </div>
    </div>
  );
}

function VoiceBlockModal({ onClose, onAdd }: { onClose: () => void; onAdd: (label: string, seconds: number) => void }) {
  const [label, setLabel] = useState("Voix off · ");
  const [seconds, setSeconds] = useState<number | null>(null);
  return (
    <Modal
      title="Voix off"
      subtitle="Enregistrez une consigne parlée (60 s au maximum). Le micro n'est utilisé que pendant l'enregistrement."
      onClose={onClose}
      width={460}
      footer={
        <>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <button type="button" className="wbtn pri" disabled={seconds === null || label.trim().length < 3} onClick={() => seconds !== null && onAdd(label.trim(), seconds)}>
            Ajouter au cours
          </button>
        </>
      }
    >
      <div className="col gap-12">
        <TextField label="Légende" value={label} onChange={setLabel} maxLength={120} />
        <VoiceNote onChange={setSeconds} label="Voix off" />
      </div>
    </Modal>
  );
}
