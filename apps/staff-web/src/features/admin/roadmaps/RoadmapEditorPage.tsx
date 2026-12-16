import { useState, type DragEvent } from "react";
import { Link, useParams } from "react-router";
import type { Roadmap, RoadmapStepEdit } from "../../../services/api/contracts/admin";
import type { Tone } from "../../../services/api/contracts/common";
import { env } from "../../../config/env";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { Checkbox, InlineSelect, TextArea, TextField } from "../../../ui/components/fields";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { ErrorState, Note, PageSkeleton, Tag, Toggle, type TagTone } from "../../../ui/components/primitives";
import { fmt, plural } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";
import { MODULES } from "../contentUi";

const TONES: Tone[] = ["mint", "peach", "pink", "sand", "lilac"];
const MIN_BANK = 20;
const STATE_TAG: Record<RoadmapStepEdit["state"], { label: string; tone: TagTone }> = {
  published: { label: "Publié", tone: "ok" },
  modified: { label: "Modifiée", tone: "warn" },
  new: { label: "Nouvelle", tone: "lilac" },
};
const CHANGE_TAG: Record<Roadmap["changes"][number]["kind"], { label: string; tone: TagTone }> = {
  modified: { label: "Modifiée", tone: "warn" },
  new: { label: "Nouvelle", tone: "lilac" },
  removed: { label: "Supprimée", tone: "err" },
};

/** 10.2 Éditeur de feuille de route ; 10.5 publication d'une version. */
export default function RoadmapEditorPage() {
  const { roadmapId = "" } = useParams();
  const query = useQuery("admin.roadmap", { roadmapId });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [adding, setAdding] = useState(false);

  if (query.error) return <Page title="Feuille de route"><ErrorState message="Feuille de route introuvable." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Feuille de route"><PageSkeleton /></Page>;
  const r = query.data;
  const archived = r.status === "archived";
  const selected = r.stepsList.find((s) => s.id === selectedId) ?? r.stepsList.find((s) => s.state !== "published") ?? r.stepsList[0];
  const selectedIndex = selected ? r.stepsList.indexOf(selected) : -1;
  const moduleLabel = MODULES.find((m) => m.key === r.module)?.label ?? r.module;

  async function update(patch: Omit<Parameters<typeof callApi<"admin.roadmap.update">>[1], "roadmapId">, success?: string) {
    try {
      query.setData(await callApi("admin.roadmap.update", { roadmapId, ...patch }));
      if (success) toast.success(success);
    } catch (e) {
      toast.error(e);
    }
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= r.stepsList.length || from === to) return;
    const order = r.stepsList.map((s) => s.id);
    const [id] = order.splice(from, 1);
    if (id) order.splice(to, 0, id);
    void update({ order });
  };

  return (
    <Page
      title={r.name}
      crumb={<Crumbs items={[{ label: "Feuilles de route", to: "/admin/feuilles-de-route" }, { label: moduleLabel }]} />}
      actions={
        <>
          {r.draftVersion ? (
            <Tag tone="warn">
              Brouillon v{r.draftVersion} · {plural(r.changes.length, "modification")}
            </Tag>
          ) : (
            <Tag tone={archived ? "grey" : "ok"}>{archived ? "Archivée" : `Publiée · v${String(r.version ?? 1)}`}</Tag>
          )}
          <a className="wbtn sec" href={env.studentAppUrl} target="_blank" rel="noopener noreferrer">
            <Icon name="eye" size={16} />
            Aperçu élève
          </a>
          <button type="button" className="wbtn pri" disabled={!r.draftVersion || archived} onClick={() => setPublishing(true)}>
            Publier{r.draftVersion ? ` la v${String(r.draftVersion)}` : ""}
          </button>
        </>
      }
    >
      {archived && (
        <Note tone="sand" icon="lock">
          Feuille de route archivée : elle n'est plus proposée aux élèves. Dupliquez-la depuis la liste pour en faire une nouvelle version.
        </Note>
      )}
      <div className="rm-editor">
        <div className="col gap-12 min0">
          <div className="wcard row wrap" style={{ padding: "10px 14px", gap: 18 }}>
            <span className="row gap-8 t13">
              <span className="muted">Passage</span>
              <InlineSelect
                label="Bonnes réponses pour passer"
                width={90}
                value={String(r.passScore)}
                onChange={(v) => void update({ passScore: Number(v) }, "Règle de passage modifiée")}
                options={Array.from({ length: 6 }, (_, i) => i + 5)
                  .filter((n) => n <= r.quizLength)
                  .map((n) => ({ value: String(n), label: `${String(n)} / ${String(r.quizLength)}` }))}
              />
            </span>
            <span className="row gap-8 t13">
              <span className="muted">Questions</span>
              <InlineSelect
                label="Questions par essai"
                width={74}
                value={String(r.quizLength)}
                onChange={(v) => void update({ quizLength: Number(v) }, "Nombre de questions modifié")}
                options={Array.from({ length: 16 }, (_, i) => i + 5)
                  .filter((n) => n >= r.passScore)
                  .map((n) => ({ value: String(n), label: String(n) }))}
              />
            </span>
            <span className="row gap-8 t13">
              <Toggle checked={r.guestAccess} onChange={(v) => void update({ guestAccess: v })} label="Accessible sans compte" disabled={archived} />
              <span className="nw">Sans compte</span>
            </span>
          </div>
          <div className="row between">
            <b className="fw6 t13">Étapes · de bas en haut</b>
            <button type="button" className="wbtn soft sm" onClick={() => setAdding(true)} disabled={archived}>
              <Icon name="plus" size={16} />
              Ajouter
            </button>
          </div>
          <ol className="col gap-8" style={{ flexDirection: "column-reverse", listStyle: "none", margin: 0, padding: 0 }}>
            {r.stepsList.map((s, i) => (
              <StepRow key={s.id} step={s} index={i} selected={s.id === selected?.id} quizLength={r.quizLength} locked={archived} onSelect={() => setSelectedId(s.id)} onMove={move} />
            ))}
          </ol>
          <div className="t11 muted2">Glisser-déposer pour réordonner, ou utilisez les flèches dans le panneau de l'étape.</div>
        </div>

        {selected ? (
          <StepPanel
            key={selected.id}
            step={selected}
            index={selectedIndex}
            count={r.stepsList.length}
            quizLength={r.quizLength}
            locked={archived}
            onRename={(title) => void update({ step: { id: selected.id, title } }, "Titre enregistré")}
            onTone={(tone) => void update({ step: { id: selected.id, tone } })}
            onMove={(to) => move(selectedIndex, to)}
            onRemove={async () => {
              if (await confirmAction({ title: `Supprimer l'étape « ${selected.title} » ?`, message: "Le cours et la banque de questions de l'étape seront retirés du brouillon.", confirmLabel: "Supprimer", danger: true })) {
                await update({ removeStep: selected.id }, "Étape supprimée");
                setSelectedId(null);
              }
            }}
          />
        ) : (
          <div />
        )}

        <RoadmapPhone roadmap={r} index={selectedIndex} moduleLabel={moduleLabel} />
      </div>

      {adding && (
        <AddStepModal
          onClose={() => setAdding(false)}
          onAdd={async (title) => {
            const next = await callApi("admin.roadmap.update", { roadmapId, addStep: title });
            query.setData(next);
            setSelectedId(next.stepsList.at(-1)?.id ?? null);
            setAdding(false);
            toast.success("Étape ajoutée : complétez son cours et sa banque de questions");
          }}
        />
      )}
      {publishing && <PublishModal roadmap={r} onClose={() => setPublishing(false)} onPublished={(next) => query.setData(next)} />}
    </Page>
  );
}

function StepRow({ step, index, selected, quizLength, locked, onSelect, onMove }: { step: RoadmapStepEdit; index: number; selected: boolean; quizLength: number; locked: boolean; onSelect: () => void; onMove: (from: number, to: number) => void }) {
  const [over, setOver] = useState(false);
  const short = step.bankSize < MIN_BANK;
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const from = Number(e.dataTransfer.getData("text/plain"));
    if (!Number.isNaN(from)) onMove(from, index);
  };
  return (
    <li
      draggable={!locked}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", String(index));
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <button
        type="button"
        className="row gap-12 w-full"
        aria-pressed={selected}
        onClick={onSelect}
        style={{ padding: "9px 12px", borderRadius: 12, background: selected ? "var(--mint-100)" : "#fff", border: `1.3px solid ${selected || over ? "var(--teal-600)" : "var(--ink-100)"}`, textAlign: "left" }}
      >
        <Icon name="grip" size={16} style={{ color: "#9AA5A5", cursor: locked ? "default" : "grab" }} />
        <span className="step-num" style={{ background: selected ? "var(--teal-600)" : "var(--mint-200)", color: selected ? "#fff" : "var(--teal-700)" }}>
          {index + 1}
        </span>
        <span className="grow min0">
          <b className="fw5 t13 ell" style={{ display: "block" }}>
            {step.title}
          </b>
          <span className="t11 muted ell" style={{ display: "block" }}>
            {plural(step.activities, "activité")} · {short ? <span style={{ color: "var(--error)" }}>banque {step.bankSize}/{MIN_BANK}</span> : `${String(step.bankSize)} questions, ${String(quizLength)} par essai`}
          </span>
        </span>
        <Tag tone={STATE_TAG[step.state].tone}>{STATE_TAG[step.state].label}</Tag>
      </button>
    </li>
  );
}

interface StepPanelProps {
  step: RoadmapStepEdit;
  index: number;
  count: number;
  quizLength: number;
  locked: boolean;
  onRename: (title: string) => void;
  onTone: (tone: Tone) => void;
  onMove: (to: number) => void;
  onRemove: () => Promise<void>;
}

function StepPanel({ step, index, count, quizLength, locked, onRename, onTone, onMove, onRemove }: StepPanelProps) {
  const [title, setTitle] = useState(step.title);
  const commit = () => {
    const t = title.trim();
    if (t.length >= 2 && t !== step.title) onRename(t);
    else setTitle(step.title);
  };
  return (
    <div className="wcard col gap-12">
      <div className="row between">
        <b className="fw6">Étape {index + 1}</b>
        <Tag tone={STATE_TAG[step.state].tone}>{step.state === "modified" ? "Modifiée depuis la version publiée" : STATE_TAG[step.state].label}</Tag>
      </div>
      <TextField
        label="Titre"
        value={title}
        onChange={setTitle}
        maxLength={80}
        disabled={locked}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
      />
      <fieldset className="field">
        <legend className="t12 fw5" style={{ color: "var(--ink-600)", marginBottom: 6 }}>
          Illustration de l'étape
        </legend>
        <div className="row gap-8" role="radiogroup" aria-label="Couleur de l'étape">
          {TONES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={step.tone === t}
              aria-label={t}
              disabled={locked}
              className={`arch a-${t}`}
              style={{ width: 34, height: 40, boxShadow: step.tone === t ? "0 0 0 2px var(--teal-600)" : undefined }}
              onClick={() => onTone(t)}
            />
          ))}
        </div>
      </fieldset>
      <div className="row gap-8">
        <button type="button" className="wbtn sec sm" onClick={() => onMove(index - 1)} disabled={locked || index === 0}>
          <Icon name="down" size={14} />
          Descendre
        </button>
        <button type="button" className="wbtn sec sm" onClick={() => onMove(index + 1)} disabled={locked || index === count - 1}>
          <Icon name="up" size={14} />
          Monter
        </button>
      </div>
      <div className="sep" />
      <div className="row between">
        <div>
          <b className="fw5 t13">Cours</b>
          <div className="t11 muted">{plural(step.activities, "activité")}</div>
        </div>
        <Link to={`/admin/cours/${step.courseId}`} className="wbtn soft sm">
          <Icon name="edit" size={16} />
          Modifier
        </Link>
      </div>
      <div className="row between">
        <div>
          <b className="fw5 t13">Quiz d'étape</b>
          <div className="t11 muted">
            {step.bankSize} questions · {quizLength} par essai
          </div>
        </div>
        <Link to={`/admin/banques/${step.bankId}`} className="wbtn soft sm">
          <Icon name="edit" size={16} />
          Banque
        </Link>
      </div>
      <div className="row between">
        <div>
          <b className="fw5 t13">Exercices conseillés</b>
          <div className="t11 muted">Vus par les professeurs</div>
        </div>
        <Link to="/admin/exercices" className="wbtn sec sm" aria-label={`${String(step.recommended)} exercices conseillés`}>
          {step.recommended}
        </Link>
      </div>
      <div className="sep" />
      {step.activeHomework > 0 && (
        <Note tone="pink" icon="alert">
          <b>Suppression impossible</b> : {plural(step.activeHomework, "devoir actif utilise", "devoirs actifs utilisent")} cette étape.
        </Note>
      )}
      <AsyncButton className="wbtn danger" onClick={onRemove} disabled={locked || step.activeHomework > 0 || count <= 1}>
        <Icon name="trash" size={16} />
        Supprimer l'étape
      </AsyncButton>
    </div>
  );
}

/** Aperçu du chemin d'étapes tel que l'élève le voit (lecture du bas vers le haut). */
function RoadmapPhone({ roadmap, index, moduleLabel }: { roadmap: Roadmap; index: number; moduleLabel: string }) {
  const around = [index - 1, index, index + 1, index + 2].filter((i) => i >= 0 && i < roadmap.stepsList.length);
  const offsets = ["-26px", "22px", "-18px", "26px"];
  return (
    <div className="sim" style={{ padding: "16px 12px" }}>
      <b className="fw5 t12">Aperçu élève</b>
      <div className="phone" role="img" aria-label={`Chemin de la feuille de route, étape ${String(index + 1)} mise en avant`}>
        <div className="ph-top">
          <i />
        </div>
        <div className="ph-body" style={{ gap: 8 }}>
          <div className="row gap-8">
            <Icon name="back" size={16} />
            <div className="grow">
              <b className="t13">{moduleLabel}</b>
              <div className="t11 muted">
                étape {index + 1} sur {roadmap.stepsList.length}
              </div>
            </div>
          </div>
          <div className="note sand" style={{ padding: "8px 10px", fontSize: 10.5 }}>
            <Icon name="star" size={14} />
            <span>
              Lis le cours, puis réussis le quiz : <b>{roadmap.passScore}/{roadmap.quizLength}</b> minimum pour monter d'une étape.
            </span>
          </div>
          <div className="col" style={{ flexDirection: "column-reverse", gap: 18, padding: "10px 0", alignItems: "center", flex: 1 }}>
            {around.map((i, k) => {
              const s = roadmap.stepsList[i];
              if (!s) return null;
              const state = i < index ? "done" : i === index ? "current" : "locked";
              return (
                <div key={s.id} className="row gap-8" style={{ transform: `translateX(${offsets[k] ?? "0"})` }}>
                  <span
                    className="avatar"
                    style={{
                      width: state === "current" ? 50 : 40,
                      height: state === "current" ? 50 : 40,
                      background: state === "current" ? "var(--teal-600)" : state === "done" ? "var(--mint-300)" : "var(--ink-100)",
                      color: state === "current" ? "#fff" : state === "done" ? "var(--teal-700)" : "#9AA5A5",
                    }}
                  >
                    <Icon name={state === "current" ? "play" : state === "done" ? "check" : "lock"} size={18} />
                  </span>
                  <span className="t11" style={{ maxWidth: 90 }}>
                    <b className="fw5">
                      {i + 1} · {s.title}
                    </b>
                    <span className="muted" style={{ display: "block" }}>
                      {state === "current" ? "À toi !" : state === "done" ? "Réussie" : "Verrouillée"}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
          <Illustration name="mascot" width={40} height={46} style={{ alignSelf: "flex-end", color: "var(--teal-600)" }} />
        </div>
      </div>
    </div>
  );
}

function AddStepModal({ onClose, onAdd }: { onClose: () => void; onAdd: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  return (
    <Modal
      title="Ajouter une étape"
      subtitle="Elle s'ajoute en haut du chemin, avec un cours et une banque de questions vides."
      onClose={onClose}
      width={440}
      footer={
        <>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" onClick={() => onAdd(title.trim())} disabled={title.trim().length < 2}>
            Ajouter
          </AsyncButton>
        </>
      }
    >
      <TextField label="Titre de l'étape" value={title} onChange={setTitle} maxLength={80} placeholder="Ex. Les nuances" data-autofocus />
    </Modal>
  );
}

function PublishModal({ roadmap: r, onClose, onPublished }: { roadmap: Roadmap; onClose: () => void; onPublished: (r: Roadmap) => void }) {
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [scheduling, setScheduling] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const [when, setWhen] = useState(() => {
    const t = openedAt + 86_400_000;
    return new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const shortBanks = r.stepsList.filter((s) => s.bankSize < MIN_BANK);
  const homework = r.stepsList.reduce((n, s) => n + s.activeHomework, 0);
  const scheduleAt = new Date(when).getTime();

  async function publish(at: number | null) {
    const next = await callApi("admin.roadmap.publish", { roadmapId: r.id, note: note.trim(), notifyTeachers: notify, scheduleAt: at });
    onPublished(next);
    toast.success(at ? `Publication programmée le ${fmt.dateTime(at)}` : `Version ${String(next.version ?? "")} publiée`);
    onClose();
  }

  return (
    <Modal
      title={`Publier la version ${String(r.draftVersion ?? "")}`}
      subtitle={`${r.name}${r.version && r.publishedAt ? ` · v${String(r.version)} publiée le ${fmt.dayMonth(r.publishedAt)}` : " · première publication"}`}
      onClose={onClose}
      width={620}
      footer={
        <>
          <span className="t11 muted2 grow">Publication journalisée : auteur, date, version.</span>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          {scheduling ? (
            <AsyncButton className="wbtn sec" onClick={() => publish(scheduleAt)} disabled={!Number.isFinite(scheduleAt) || scheduleAt <= openedAt}>
              <Icon name="calendar" size={16} />
              Confirmer la date
            </AsyncButton>
          ) : (
            <button type="button" className="wbtn sec" onClick={() => setScheduling(true)}>
              <Icon name="calendar" size={16} />
              Programmer
            </button>
          )}
          <AsyncButton className="wbtn pri" onClick={() => publish(null)} disabled={shortBanks.length > 0}>
            Publier maintenant
          </AsyncButton>
        </>
      }
    >
      <div className="col gap-16">
        <div className="col gap-8">
          <b className="fw5 t13">Modifications</b>
          {r.changes.length === 0 && <span className="t12 muted">Aucune modification enregistrée.</span>}
          {r.changes.map((c, i) => (
            <div key={i} className="row gap-12 t13" style={{ padding: "8px 12px", borderRadius: 10, background: "var(--ink-100)" }}>
              <Tag tone={CHANGE_TAG[c.kind].tone}>{CHANGE_TAG[c.kind].label}</Tag>
              <span>{c.label}</span>
            </div>
          ))}
        </div>
        <div className="col gap-8">
          <b className="fw5 t13">Effets sur les élèves et les professeurs</b>
          <Note tone="mint" icon="check">
            <b>{plural(r.activeStudents ?? 0, "élève")}</b> {(r.activeStudents ?? 0) > 1 ? "suivent" : "suit"} cette feuille de route : les étapes déjà réussies restent réussies, personne ne recule.
          </Note>
          {homework > 0 && (
            <Note tone="mint" icon="clipboard">
              <b>{plural(homework, "devoir actif", "devoirs actifs")}</b> {homework > 1 ? "utilisent" : "utilise"} des étapes modifiées : ils gardent la version actuelle jusqu'à leur échéance.
            </Note>
          )}
          {shortBanks.length > 0 && (
            <Note tone="pink" icon="alert">
              Banque incomplète ({MIN_BANK} questions minimum) : {shortBanks.map((s) => `« ${s.title} » (${String(s.bankSize)})`).join(", ")}. Complétez-la avant de publier.
            </Note>
          )}
        </div>
        <TextArea label="Note de version (visible par les professeurs)" value={note} onChange={setNote} maxLength={300} rows={2} />
        <Checkbox checked={notify} onChange={setNotify}>
          Prévenir les {plural(r.teachersUsing, "professeur")} qui utilisent cette feuille de route
        </Checkbox>
        {scheduling && <TextField label="Date de publication" type="datetime-local" value={when} onChange={setWhen} />}
      </div>
    </Modal>
  );
}
