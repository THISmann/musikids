import { useEffect, useRef, useState, type DragEvent } from "react";
import { useNavigate, useParams } from "react-router";
import type { Quiz, QuizBlock, QuizSettings, QuizSource } from "../../../services/api/contracts/quiz";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { SelectField, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Empty, ErrorState, PageSkeleton, Seg, Skeleton, SwitchRow, Tag } from "../../../ui/components/primitives";
import { fmt, plural } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";

type Kind = QuizBlock["kind"];

const KIND_INFO: Record<Kind, { label: string; icon: QuizBlock["icon"]; seconds: number; points: number }> = {
  interval: { label: "QCM audio", icon: "headphones", seconds: 20, points: 100 },
  duration: { label: "QCM image", icon: "music", seconds: 15, points: 100 },
  naming: { label: "Portée", icon: "edit", seconds: 45, points: 200 },
  dictation: { label: "Dictée mélodique", icon: "headphones", seconds: 60, points: 200 },
  clapback: { label: "Clapback", icon: "hash", seconds: 20, points: 150 },
  truefalse: { label: "Vrai / Faux", icon: "check", seconds: 15, points: 100 },
  canon: { label: "Canon en classe", icon: "users", seconds: 90, points: 300 },
};

interface Draft {
  title: string;
  settings: QuizSettings;
  blocks: QuizBlock[];
}

const SAVE_DELAY_MS = 700;

function newBlockId(blocks: readonly QuizBlock[]): string {
  let n = blocks.length + 1;
  while (blocks.some((b) => b.id === `b${String(n)}`)) n++;
  return `b${String(n)}`;
}

/** Plages de numéros « 1-3 », « 4-5 »… pour chaque bloc. */
function ranges(blocks: readonly QuizBlock[]): string[] {
  let start = 1;
  return blocks.map((b) => {
    const label = b.count > 1 ? `${String(start)}-${String(start + b.count - 1)}` : String(start);
    start += b.count;
    return label;
  });
}

/** 9.4 Composer un quiz à partir du catalogue (enregistrement automatique). */
export default function QuizComposerPage() {
  const { quizId = "" } = useParams();
  const navigate = useNavigate();
  const quiz = useQuery("teacher.quiz", { quizId });
  const cls = useQuery("teacher.class", quiz.data ? { classId: quiz.data.classId } : null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [selected, setSelected] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const pending = useRef<Promise<void> | null>(null);

  const current: Draft | null = draft ?? (quiz.data ? { title: quiz.data.title, settings: quiz.data.settings, blocks: quiz.data.blocks } : null);
  const locked = quiz.data?.status === "live" || quiz.data?.status === "done";
  const setQuizData = quiz.setData;

  useEffect(() => {
    if (!dirty || !draft) return;
    const timer = window.setTimeout(() => {
      setDirty(false);
      setSaving("saving");
      pending.current = callApi("teacher.quiz.update", { quizId, title: draft.title.trim() || "Quiz", settings: draft.settings, blocks: draft.blocks })
        .then((saved) => {
          setQuizData(saved);
          setSaving("saved");
        })
        .catch((e: unknown) => {
          setSaving("error");
          toast.error(e);
        })
        .finally(() => {
          pending.current = null;
        });
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, quizId, setQuizData]);

  if (quiz.error) return <Page title="Quiz"><ErrorState message="Quiz introuvable." onRetry={() => void quiz.reload()} /></Page>;
  if (!current || !quiz.data) return <Page title="Quiz"><PageSkeleton /></Page>;
  const q: Quiz = quiz.data;
  const d: Draft = current;

  const edit = (patch: Partial<Draft>) => {
    setDraft({ ...d, ...patch });
    setDirty(true);
  };
  const setSettings = (patch: Partial<QuizSettings>) => edit({ settings: { ...d.settings, ...patch } });
  const setBlock = (id: string, patch: Partial<QuizBlock>) => edit({ blocks: d.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= d.blocks.length || from === to) return;
    const next = [...d.blocks];
    const [b] = next.splice(from, 1);
    if (b) next.splice(to, 0, b);
    edit({ blocks: next });
  };

  const addSource = (s: QuizSource) => {
    if (d.blocks.length >= 20) {
      toast.error("20 blocs au maximum.");
      return;
    }
    const info = KIND_INFO[s.kind];
    const block: QuizBlock = {
      id: newBlockId(d.blocks),
      sourceId: s.id,
      kind: s.kind,
      icon: info.icon,
      title: s.title.slice(0, 80),
      detail: `${info.label} · tiré de « ${s.title} »`.slice(0, 140),
      count: s.kind === "naming" || s.kind === "dictation" ? 1 : 2,
      seconds: info.seconds,
      points: info.points,
    };
    edit({ blocks: [...d.blocks, block] });
    setSelected(block.id);
  };

  const total = d.blocks.reduce((n, b) => n + b.count, 0);
  const minutes = Math.max(1, Math.round(d.blocks.reduce((n, b) => n + b.count * (b.seconds + 10), 0) / 60));
  const labels = ranges(d.blocks);
  const teamCount = cls.data?.teams.length ?? 0;

  async function flush() {
    if (pending.current) await pending.current;
    if (dirty) {
      setDirty(false);
      const saved = await callApi("teacher.quiz.update", { quizId, title: d.title.trim() || "Quiz", settings: d.settings, blocks: d.blocks });
      quiz.setData(saved);
    }
  }

  async function openRoom() {
    await flush();
    await callApi("teacher.quiz.open", { quizId });
    void navigate(`/prof/quiz/${quizId}/attente`);
  }

  return (
    <Page
      title={d.title || "Quiz"}
      crumb={<Crumbs items={[{ label: "Quiz", to: "/prof/quiz" }, { label: q.className }]} />}
      actions={
        <>
          <span className="t12 muted" role="status">
            {saving === "saving" ? "Enregistrement…" : saving === "saved" ? "Enregistré" : saving === "error" ? "Non enregistré" : q.scheduledAt ? `Programmé ${fmt.dateTime(q.scheduledAt)}` : ""}
          </span>
          {!locked && (
            <button type="button" className="wbtn sec" onClick={() => setScheduling(true)}>
              <Icon name="calendar" size={16} />
              Programmer
            </button>
          )}
          {q.status === "live" ? (
            <button type="button" className="wbtn pri" onClick={() => void navigate(`/prof/quiz/${quizId}/direct`)}>
              <Icon name="bolt" size={16} />
              Piloter
            </button>
          ) : q.status !== "done" ? (
            <AsyncButton className="wbtn pri" onClick={openRoom} disabled={d.blocks.length === 0}>
              <Icon name="bolt" size={16} />
              Ouvrir la salle
            </AsyncButton>
          ) : (
            <Tag tone="ok">Terminé</Tag>
          )}
        </>
      }
    >
      <div className="composer">
        <SourcePanel onAdd={addSource} disabled={locked} />

        <div className="col gap-8 min0">
          <TextField label="Titre du quiz" value={d.title} onChange={(v) => edit({ title: v })} maxLength={80} disabled={locked} />
          <div className="row between">
            <b className="fw6">
              {plural(total, "question")} · environ {minutes} min
            </b>
            <span className="t12 muted hide-tablet">Glissez pour changer l'ordre</span>
          </div>
          {d.blocks.length === 0 && <Empty icon="bolt" title="Ajoutez des questions depuis le catalogue" />}
          <ol className="col gap-8" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {d.blocks.map((b, i) => (
              <BlockRow
                key={b.id}
                block={b}
                label={labels[i] ?? ""}
                index={i}
                count={d.blocks.length}
                selected={selected === b.id}
                locked={locked}
                onSelect={() => setSelected(selected === b.id ? null : b.id)}
                onChange={(patch) => setBlock(b.id, patch)}
                onMove={move}
                onRemove={() => edit({ blocks: d.blocks.filter((x) => x.id !== b.id) })}
              />
            ))}
          </ol>
        </div>

        <fieldset className="wcard col gap-12" style={{ padding: 16 }} disabled={locked}>
          <legend className="fw6 t13" style={{ float: "left", marginBottom: 4 }}>
            Réglages du quiz
          </legend>
          <div className="col gap-4" style={{ clear: "both" }}>
            <span className="t12 muted fw5">Mode</span>
            <Seg
              label="Mode"
              value={d.settings.mode}
              onChange={(mode) => setSettings({ mode })}
              options={[
                { value: "individual", label: "Individuel" },
                { value: "team", label: "En équipe" },
              ]}
            />
          </div>
          {d.settings.mode === "team" && (
            <>
              <div className="col gap-4">
                <span className="t12 muted fw5">Réponse d'équipe</span>
                <Seg
                  label="Réponse d'équipe"
                  value={d.settings.teamAnswer}
                  onChange={(teamAnswer) => setSettings({ teamAnswer })}
                  options={[
                    { value: "captain", label: "Capitaine" },
                    { value: "vote", label: "Vote" },
                    { value: "unanimous", label: "Unanimité" },
                  ]}
                />
                <span className="t11 muted2">
                  {d.settings.teamAnswer === "captain" ? "Le capitaine tourne à chaque question." : d.settings.teamAnswer === "vote" ? "La réponse majoritaire est retenue." : "Toute l'équipe doit être d'accord."}
                </span>
              </div>
              <SelectField
                label="Équipes"
                value={d.settings.teams}
                onChange={(teams) => setSettings({ teams })}
                options={[
                  { value: "permanent", label: `Équipes permanentes (${String(teamCount)})`, disabled: teamCount < 2 },
                  { value: "auto", label: "Automatique (selon le niveau)" },
                  { value: "manual", label: "Manuelle" },
                ]}
              />
            </>
          )}
          <div className="col gap-4" role="radiogroup" aria-label="Les sons sont joués">
            <span className="t12 muted fw5">Les sons sont joués</span>
            {(
              [
                ["devices", "Sur chaque téléphone"],
                ["teacher", "Sur l'écran du prof"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className={`opt compact ${d.settings.sound === value ? "on" : ""}`}>
                <input type="radio" className="radio" name="sound" checked={d.settings.sound === value} onChange={() => setSettings({ sound: value })} />
                <b>{label}</b>
              </label>
            ))}
          </div>
          <SwitchRow checked={d.settings.speedBonus} onChange={(speedBonus) => setSettings({ speedBonus })}>
            Bonus de rapidité
          </SwitchRow>
          <SwitchRow checked={d.settings.intermediateRanking} onChange={(intermediateRanking) => setSettings({ intermediateRanking })}>
            Classement intermédiaire
          </SwitchRow>
        </fieldset>
      </div>
      {scheduling && (
        <ScheduleModal
          initial={q.scheduledAt}
          onClose={() => setScheduling(false)}
          onSave={async (at) => {
            await flush();
            quiz.setData(await callApi("teacher.quiz.update", { quizId, scheduledAt: at }));
            toast.success(at ? `Quiz programmé le ${fmt.dateTime(at)}` : "Programmation retirée");
            setScheduling(false);
          }}
        />
      )}
    </Page>
  );
}

function SourcePanel({ onAdd, disabled }: { onAdd: (s: QuizSource) => void; disabled: boolean }) {
  const [query, setQuery] = useState("");
  const sources = useQuery("teacher.quiz.sources", query.trim() ? { query: query.trim() } : {});
  return (
    <div className="wcard col gap-8" style={{ padding: 14, alignSelf: "start" }}>
      <b className="fw6 t13">Ajouter depuis le catalogue</b>
      <div className="input pill">
        <Icon name="search" size={16} />
        <input type="search" placeholder="Chercher" aria-label="Chercher une source de questions" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={80} />
      </div>
      <div className="col gap-8" style={{ maxHeight: 460, overflowY: "auto" }}>
        {!sources.data && <Skeleton height={200} />}
        {sources.data?.map((s) => (
          <div key={s.id} className="row gap-8" style={{ padding: "7px 10px", borderRadius: 10, background: "var(--ink-100)" }}>
            <div className="grow min0">
              <b className="fw5 t12 ell" style={{ display: "block" }}>
                {s.title}
              </b>
              <span className="t11 muted">{KIND_INFO[s.kind].label}</span>
            </div>
            <button type="button" className="ibtn" style={{ width: 28, height: 28, background: "#fff", color: "var(--teal-600)", flex: "none" }} onClick={() => onAdd(s)} disabled={disabled} aria-label={`Ajouter ${s.title}`}>
              <Icon name="plus" size={16} />
            </button>
          </div>
        ))}
        {sources.data?.length === 0 && <span className="t12 muted">Aucun résultat.</span>}
      </div>
      <div className="t11 muted2">Pas de questions à rédiger : elles sont tirées des exercices du catalogue.</div>
    </div>
  );
}

interface BlockRowProps {
  block: QuizBlock;
  label: string;
  index: number;
  count: number;
  selected: boolean;
  locked: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<QuizBlock>) => void;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
}

function BlockRow({ block, label, index, count, selected, locked, onSelect, onChange, onMove, onRemove }: BlockRowProps) {
  const [over, setOver] = useState(false);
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
      className="col gap-8"
      style={{
        padding: "9px 12px",
        borderRadius: 12,
        border: `1.3px solid ${selected || over ? "var(--teal-600)" : "var(--ink-100)"}`,
        background: selected ? "var(--mint-100)" : "#fff",
      }}
    >
      <div className="row gap-12">
        <Icon name="grip" size={16} style={{ color: "#9AA5A5", cursor: locked ? "default" : "grab" }} />
        <span className="fw6 t12 nw" style={{ width: 38, flex: "none", color: "var(--ink-600)" }}>
          {label}
        </span>
        <span className="arch a-mint" style={{ width: 30, height: 30, display: "grid", placeItems: "center", flex: "none" }}>
          <Icon name={block.icon} size={16} style={{ color: "var(--teal-700)" }} />
        </span>
        <button type="button" className="grow min0" style={{ textAlign: "left" }} onClick={onSelect} aria-expanded={selected}>
          <b className="fw5 t13 ell" style={{ display: "block" }}>
            {block.title}
          </b>
          <span className="t11 muted ell" style={{ display: "block" }}>
            {block.detail} · {plural(block.count, "question")}
          </span>
        </button>
        <Tag tone="grey" icon="clock" style={{ whiteSpace: "nowrap" }}>
          {block.seconds} s · {block.points} pts
        </Tag>
      </div>
      {selected && !locked && (
        <div className="row gap-12 wrap" style={{ paddingLeft: 62 }}>
          <NumberField label="Questions" value={block.count} min={1} max={5} onChange={(count) => onChange({ count })} />
          <NumberField label="Secondes" value={block.seconds} min={10} max={120} step={5} onChange={(seconds) => onChange({ seconds })} />
          <NumberField label="Points" value={block.points} min={50} max={500} step={50} onChange={(points) => onChange({ points })} />
          <span className="grow" />
          <button type="button" className="ibtn" onClick={() => onMove(index, index - 1)} disabled={index === 0} aria-label="Monter">
            <Icon name="up" size={16} />
          </button>
          <button type="button" className="ibtn" onClick={() => onMove(index, index + 1)} disabled={index === count - 1} aria-label="Descendre">
            <Icon name="down" size={16} />
          </button>
          <button type="button" className="wbtn ghost sm" style={{ color: "var(--error)" }} onClick={onRemove}>
            <Icon name="trash" size={14} />
            Retirer
          </button>
        </div>
      )}
    </li>
  );
}

function NumberField({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="col gap-4 t11 muted">
      {label}
      <input
        type="number"
        className="num-input"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Math.round(Number(e.target.value));
          if (Number.isFinite(v)) onChange(Math.max(min, Math.min(max, v)));
        }}
      />
    </label>
  );
}

function ScheduleModal({ initial, onClose, onSave }: { initial: number | null; onClose: () => void; onSave: (at: number | null) => Promise<void> }) {
  const [openedAt] = useState(() => Date.now());
  const [value, setValue] = useState(() => {
    const start = initial ?? openedAt + 24 * 3_600_000;
    return new Date(start - new Date(start).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const at = new Date(value).getTime();
  const valid = Number.isFinite(at) && at > openedAt;
  return (
    <Modal
      title="Programmer le quiz"
      subtitle="Les élèves voient la date dans l'application. La salle s'ouvre quand vous le décidez."
      onClose={onClose}
      width={440}
      footer={
        <>
          {initial && (
            <AsyncButton className="wbtn ghost" onClick={() => onSave(null)}>
              Retirer la date
            </AsyncButton>
          )}
          <span className="grow" />
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" onClick={() => onSave(at)} disabled={!valid}>
            Programmer
          </AsyncButton>
        </>
      }
    >
      <TextField label="Date et heure" type="datetime-local" value={value} onChange={setValue} error={valid ? null : "Choisissez une date à venir."} data-autofocus />
    </Modal>
  );
}
