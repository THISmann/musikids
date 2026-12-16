import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { ClassSummary } from "../../../services/api/contracts/classes";
import { ClassCreateSchema } from "../../../services/api/contracts/classes";
import type { ClassColor, IllustrationKey, Instrument, Level } from "../../../services/api/contracts/common";
import { callApi, useQuery } from "../../../services/useApi";
import { toast } from "../../../ui/components/feedback";
import { SelectField, TextField } from "../../../ui/components/fields";
import { Icon, Illustration, type IllustrationName } from "../../../ui/components/Icon";
import { Menu } from "../../../ui/components/Menu";
import { Modal } from "../../../ui/components/Modal";
import { Empty, ErrorState, Note, Skeleton, Tag } from "../../../ui/components/primitives";
import { CLASS_HEX, INSTRUMENT_LABELS, LEVEL_LABELS, plural } from "../../../ui/format";
import { Page, refreshShell } from "../../../ui/layout/StaffShell";

const ART: Record<IllustrationKey, { name: IllustrationName; w: number; h: number }> = {
  piano: { name: "ill-piano", w: 84, h: 52 },
  recorder: { name: "ill-recorder", w: 22, h: 120 },
  violin: { name: "ill-violin", w: 52, h: 120 },
  conga: { name: "ill-conga", w: 62, h: 70 },
  guitar: { name: "ill-guitar", w: 52, h: 110 },
  clarinet: { name: "ill-clarinet", w: 24, h: 120 },
};
const TONE: Record<ClassColor, string> = { teal: "mint", peach: "peach", lilac: "lilac", sand: "sand", pink: "pink" };

/** 7.3 Mes classes et création d'une classe. */
export default function ClassesPage() {
  const { data, error, reload } = useQuery("teacher.classes", {});
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const shown = (data ?? []).filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Page
      title="Mes classes"
      actions={
        <>
          <div className="input pill search-box" style={{ width: 220 }}>
            <Icon name="search" size={16} />
            <input type="search" placeholder="Chercher une classe" aria-label="Chercher une classe" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} />
          </div>
          <button type="button" className="wbtn pri" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} />
            Créer une classe
          </button>
        </>
      }
    >
      {error ? <ErrorState message="Impossible de charger vos classes." onRetry={() => void reload()} /> : null}
      <div className="cards-3">
        {!data && !error && [0, 1, 2].map((i) => <Skeleton key={i} height={236} />)}
        {shown.map((c) => (
          <ClassCard key={c.id} cls={c} />
        ))}
        {data && (
          <button type="button" className="dashed-card" onClick={() => setCreating(true)}>
            <span className="col gap-8" style={{ alignItems: "center" }}>
              <Icon name="plus-sq" size={30} />
              <b className="fw5">Créer une classe</b>
              <span className="t12 muted">Nom, niveau, instrument, couleur</span>
            </span>
          </button>
        )}
      </div>
      {data && shown.length === 0 && query && <Empty icon="search" title="Aucune classe ne correspond" />}
      {creating && (
        <CreateClassModal
          onClose={() => setCreating(false)}
          onCreated={(c) => {
            setCreating(false);
            refreshShell();
            toast.success(`Classe « ${c.name} » créée`);
            void navigate(`/prof/classes/${c.id}`);
          }}
        />
      )}
    </Page>
  );
}

function ClassCard({ cls }: { cls: ClassSummary }) {
  const navigate = useNavigate();
  const art = ART[cls.illustration];
  return (
    <article className="wcard hoverable" style={{ padding: 0, overflow: "hidden", position: "relative" }}>
      <div className={`class-art a-${TONE[cls.color]}`}>
        <div className="arch-bg">
          <Illustration name={art.name} width={art.w} height={art.h} style={{ color: "var(--teal-700)", marginTop: -30 }} />
        </div>
        <span className="tag white slot">
          <span className="dot sm" style={{ background: CLASS_HEX[cls.color] }} />
          {cls.schedule}
        </span>
      </div>
      <div className="col gap-8" style={{ padding: "14px 18px 16px" }}>
        <div className="row between">
          <Link to={`/prof/classes/${cls.id}`} className="fw6" style={{ fontSize: 16 }}>
            {cls.name}
            <span style={{ position: "absolute", inset: 0 }} aria-hidden="true" />
          </Link>
          <div style={{ position: "relative", zIndex: 1 }}>
            <Menu
              label={`Actions pour ${cls.name}`}
              entries={[
                { label: "Ouvrir la classe", icon: "users", onSelect: () => void navigate(`/prof/classes/${cls.id}`) },
                { label: "Donner un exercice", icon: "clipboard", onSelect: () => void navigate(`/prof/catalogue?classe=${cls.id}`) },
                { label: "Suivre la feuille de route", icon: "route", onSelect: () => void navigate(`/prof/feuilles-de-route/${cls.roadmapId}?classe=${cls.id}`) },
                { label: "Statistiques", icon: "chart", onSelect: () => void navigate(`/prof/statistiques?classe=${cls.id}`) },
                { kind: "sep" },
                { label: "Réglages", icon: "gear", onSelect: () => void navigate(`/prof/classes/${cls.id}/reglages`) },
              ]}
            />
          </div>
        </div>
        <div className="t12 muted">
          {plural(cls.studentCount, "élève")} · {cls.year}
        </div>
        <div className="row gap-8 wrap">
          {cls.activeHomework > 0 && <Tag tone="peach">{plural(cls.activeHomework, "devoir en cours", "devoirs en cours")}</Tag>}
          {cls.nextQuiz && <Tag tone="info">{cls.nextQuiz}</Tag>}
          {cls.coTeacher && <Tag tone="grey">Co-enseignant·e : {cls.coTeacher}</Tag>}
          {!cls.ranking && <Tag tone="grey">Classement désactivé</Tag>}
        </div>
      </div>
    </article>
  );
}

function schoolYear(now = new Date()): string {
  const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${String(y)}-${String(y + 1)}`;
}

function CreateClassModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: ClassSummary) => void }) {
  const year = schoolYear();
  const next = `${String(Number(year.slice(0, 4)) + 1)}-${String(Number(year.slice(0, 4)) + 2)}`;
  const [form, setForm] = useState({
    name: "",
    year,
    level: "initiation" as Level,
    instrument: "none" as Instrument,
    color: "pink" as ClassColor,
    illustration: "piano" as IllustrationKey,
    schedule: "",
    coTeacherEmail: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  async function submit() {
    const parsed = ClassCreateSchema.safeParse(form);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      onCreated(await callApi("teacher.class.create", parsed.data));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Créer une classe"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="wbtn" onClick={onClose}>
            Annuler
          </button>
          <button type="button" className="wbtn pri" disabled={busy} onClick={() => void submit()}>
            Créer la classe
          </button>
        </>
      }
    >
      <div className="grid2" style={{ gap: 14 }}>
        <TextField label="Nom de la classe" value={form.name} onChange={(v) => set("name", v)} maxLength={60} placeholder="Initiation 3" error={errors.name} data-autofocus />
        <SelectField label="Année scolaire" value={form.year} onChange={(v) => set("year", v)} options={[{ value: year, label: year }, { value: next, label: next }]} />
        <SelectField label="Niveau" value={form.level} onChange={(v) => set("level", v)} options={Object.entries(LEVEL_LABELS).map(([value, label]) => ({ value: value as Level, label }))} />
        <SelectField
          label="Instrument (facultatif)"
          value={form.instrument}
          onChange={(v) => set("instrument", v)}
          options={Object.entries(INSTRUMENT_LABELS).map(([value, label]) => ({ value: value as Instrument, label }))}
        />
      </div>
      <fieldset className="field">
        <legend className="label" style={{ marginBottom: 6 }}>
          Couleur et illustration
        </legend>
        <div className="row gap-12 wrap">
          <div className="row gap-12" role="radiogroup" aria-label="Couleur">
            {(Object.keys(CLASS_HEX) as ClassColor[]).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={form.color === c}
                aria-label={{ teal: "Vert d'eau", peach: "Pêche", lilac: "Lilas", sand: "Sable", pink: "Rose" }[c]}
                className="swatch"
                style={{ background: CLASS_HEX[c] }}
                onClick={() => set("color", c)}
              />
            ))}
          </div>
          <span className="vsep" style={{ height: 30, alignSelf: "center" }} />
          <div className="row gap-8 wrap" role="radiogroup" aria-label="Illustration">
            {(Object.keys(ART) as IllustrationKey[]).map((k) => {
              const a = ART[k];
              const scale = Math.min(34 / a.w, 32 / a.h);
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={form.illustration === k}
                  aria-label={{ piano: "Piano", recorder: "Flûte", violin: "Violon", conga: "Percussions", guitar: "Guitare", clarinet: "Clarinette" }[k]}
                  className={`arch ${form.illustration === k ? `a-${TONE[form.color]}` : "a-grey"}`}
                  style={{ width: 40, height: 44, display: "grid", placeItems: "center", boxShadow: form.illustration === k ? "0 0 0 2px var(--teal-600)" : undefined }}
                  onClick={() => set("illustration", k)}
                >
                  <Illustration name={a.name} width={a.w * scale} height={a.h * scale} style={{ color: "var(--teal-700)" }} />
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>
      <TextField label="Horaire du cours (affiché aux élèves)" icon="calendar" value={form.schedule} onChange={(v) => set("schedule", v)} placeholder="Vendredi · 17 h 30" maxLength={60} error={errors.schedule} />
      <Note tone="mint" icon="user-plus">
        Après la création, vous ajoutez vos élèves avec leur <b>code élève</b> (ex. LEA-4821). Un enfant ne peut pas rejoindre une classe tout seul.
      </Note>
      <TextField
        label="Co-enseignant (facultatif)"
        icon="mail"
        type="email"
        value={form.coTeacherEmail}
        onChange={(v) => set("coTeacherEmail", v)}
        placeholder="adresse e-mail d'un collègue"
        maxLength={254}
        error={errors.coTeacherEmail ? "Adresse e-mail invalide" : null}
      />
    </Modal>
  );
}
