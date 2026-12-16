import { useState } from "react";
import { useParams } from "react-router";
import { CanonSaveSchema, FIGURE_BEATS, type Canon, type Figure } from "../../../services/api/contracts/admin";
import { audio } from "../../../services/audio/audio";
import { useSession } from "../../../services/session/sessionStore";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { InlineSelect, SelectField } from "../../../ui/components/fields";
import { Icon, Illustration, type IllustrationName } from "../../../ui/components/Icon";
import { Avatar, Card, ErrorState, Note, PageSkeleton, Tag, Toggle } from "../../../ui/components/primitives";
import { fmt } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";

/** Administrateurs pouvant relire une saisie (comptes de l'équipe pédagogique). */
const REVIEWERS = ["Claire Dubois", "Karim Benali"];
const KEYS = ["Do majeur", "Fa majeur", "Sol majeur", "Ré majeur", "Si♭ majeur", "La mineur", "Ré mineur"];
const TIMBRES = ["Piano", "Flûte", "Voix", "Xylophone"];
const VOICE_BG = ["var(--mint-100)", "#FDF0E6", "#F0EDFB", "var(--sand-200)"];
const VOICE_LINE = ["var(--teal-600)", "#E79A6B", "#9C8FD8", "#E0B04B"];
const PALETTE: { figure: Figure; label: string; ill: IllustrationName; w: number }[] = [
  { figure: "w", label: "Ronde", ill: "n-w", w: 16 },
  { figure: "h", label: "Blanche", ill: "n-h", w: 14 },
  { figure: "q", label: "Noire", ill: "n-q", w: 14 },
  { figure: "8", label: "Deux croches", ill: "n-8", w: 26 },
  { figure: "3", label: "Triolet de croches", ill: "n-3", w: 30 },
];
const FIGURE_ILL: Record<Exclude<Figure, "r">, { ill: IllustrationName; w: number }> = { q: { ill: "n-q", w: 7.6 }, h: { ill: "n-h", w: 7.6 }, w: { ill: "n-w", w: 9.4 }, "8": { ill: "n-8", w: 15.3 }, "3": { ill: "n-3", w: 17 } };

type Draft = Pick<Canon, "tempo" | "meter" | "key" | "metronome" | "measures" | "fermatas" | "studentVoice" | "timbre" | "repeats">;
const draftOf = (c: Canon): Draft => ({ tempo: c.tempo, meter: c.meter, key: c.key, metronome: c.metronome, measures: c.measures.map((m) => [...m]), fermatas: [...c.fermatas], studentVoice: c.studentVoice, timbre: c.timbre, repeats: c.repeats });
const beatsOf = (m: readonly Figure[]) => m.reduce((n, f) => n + FIGURE_BEATS[f], 0);
/** Largeur (px) d'une case de mesure : les figures tiennent sans déborder. */
const cellWidth = (m: readonly Figure[] | undefined) => Math.max(46, Math.ceil((m ?? []).reduce((w, f) => w + (f === "r" ? 9 : FIGURE_ILL[f].w) + 2, 14)));

/** Instants d'attaque (en temps) des figures d'une mesure. */
function attacks(measure: readonly Figure[]): number[] {
  const out: number[] = [];
  let t = 0;
  for (const f of measure) {
    if (f === "8") out.push(t, t + 0.5);
    else if (f === "3") out.push(t, t + 1 / 3, t + 2 / 3);
    else if (f !== "r") out.push(t);
    t += FIGURE_BEATS[f];
  }
  return out;
}

/** 11.5 Éditeur de canon : voix décalées, points d'orgue, double vérification. */
export default function CanonEditorPage() {
  const { canonId = "" } = useParams();
  const query = useQuery("admin.canon", { canonId });
  if (query.error) return <Page title="Canon" crumb={<Crumbs items={[{ label: "Recueils", to: "/admin/recueils?recueil=col-canons" }, { label: "Canons" }]} />}><ErrorState message="Ce canon n'a pas encore été saisi dans l'éditeur rythmique." /></Page>;
  if (!query.data) return <Page title="Canon"><PageSkeleton /></Page>;
  return <CanonEditor key={`${query.data.id}-${query.data.verification}`} canon={query.data} onSaved={query.setData} />;
}

function CanonEditor({ canon, onSaved }: { canon: Canon; onSaved: (c: Canon) => void }) {
  const user = useSession((s) => s.user);
  const [draft, setDraft] = useState<Draft>(() => draftOf(canon));
  const [selected, setSelected] = useState(0);
  const [reviewer, setReviewer] = useState(() => REVIEWERS.find((r) => r !== user?.displayName) ?? REVIEWERS[0] ?? "");
  const beatsPerMeasure = Number(draft.meter.split("/")[0]);
  const wrong = draft.measures.map((m, i) => (beatsOf(m) !== beatsPerMeasure ? i : -1)).filter((i) => i >= 0);
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftOf(canon));
  const isAuthor = user?.id === canon.enteredById;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const columns = draft.measures.length + Math.max(...canon.voices.map((v) => v.entry - 1));
  const widths = Array.from({ length: columns }, (_, c) => Math.max(...canon.voices.map((v) => cellWidth(draft.measures[c - (v.entry - 1)]))));

  const editMeasure = (fn: (m: Figure[]) => Figure[]) => set("measures", draft.measures.map((m, i) => (i === selected ? fn([...m]) : m)));
  const addFigure = (f: Figure) => {
    const m = draft.measures[selected];
    if (!m) return;
    if (beatsOf(m) + FIGURE_BEATS[f] > beatsPerMeasure || m.length >= 8) {
      toast.error(`Mesure ${String(selected + 1)} pleine (${String(beatsPerMeasure)} temps)`);
      return;
    }
    editMeasure((x) => [...x, f]);
  };
  const toggleFermata = () => set("fermatas", draft.fermatas.includes(selected + 1) ? draft.fermatas.filter((f) => f !== selected + 1) : [...draft.fermatas, selected + 1].sort((a, b) => a - b));

  async function play() {
    await audio.unlock();
    const beat = 60_000 / draft.tempo;
    const start = audio.nowMs() + 80;
    const measureMs = beatsPerMeasure * beat;
    const voices = canon.voices.map((v, i) => ({ ...v, index: i + 1 })).filter((v) => v.index === draft.studentVoice || canon.playedVoices.includes(v.index) || v.index === 1);
    for (let rep = 0; rep < draft.repeats; rep++) {
      const offset = rep * columns * measureMs;
      for (const v of voices) {
        draft.measures.forEach((m, mi) => {
          const at = start + offset + (v.entry - 1 + mi) * measureMs;
          attacks(m).forEach((a) => audio.playClick(at + a * beat, false, 500 + v.index * 260));
        });
      }
      if (draft.metronome) for (let b = 0; b < columns * beatsPerMeasure; b++) audio.playClick(start + offset + b * beat, b % beatsPerMeasure === 0, 2000);
    }
  }

  async function save(extra: { requestReviewFrom?: string; verify?: boolean } = {}) {
    const parsed = CanonSaveSchema.safeParse({ canonId: canon.id, ...(extra.verify ? {} : draft), ...extra });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Saisie invalide");
      return;
    }
    onSaved(await callApi("admin.canon.save", parsed.data));
    toast.success(extra.verify ? "Canon vérifié : il peut être publié" : extra.requestReviewFrom ? `Demande envoyée à ${extra.requestReviewFrom}` : "Saisie enregistrée (à vérifier)");
  }

  const verificationTag =
    canon.verification === "verified" ? (
      <Tag tone="ok" icon="check">
        Vérifié par {canon.reviewer}
      </Tag>
    ) : canon.verification === "requested" ? (
      <Tag tone="info">Relecture demandée à {canon.reviewer}</Tag>
    ) : (
      <Tag tone="warn">À vérifier</Tag>
    );

  return (
    <Page
      title={canon.title}
      crumb={<Crumbs items={[{ label: "Recueils", to: "/admin/recueils?recueil=col-canons" }, { label: "Canons" }]} />}
      actions={
        <>
          {verificationTag}
          <AsyncButton className="wbtn pri" onClick={() => save()} disabled={!dirty || wrong.length > 0}>
            Enregistrer
          </AsyncButton>
        </>
      }
    >
      <div className="exercise-editor">
        <div className="col gap-16 min0">
          <div className="wcard row wrap gap-16" style={{ padding: "12px 16px" }}>
            <button type="button" className="play-round" style={{ width: 42, height: 42 }} onClick={() => void play()} aria-label="Écouter le canon">
              <Icon name="play" size={19} />
            </button>
            <span className="row gap-8 t13">
              <span className="muted">Tempo</span>
              <InlineSelect label="Tempo" width={80} value={String(draft.tempo)} onChange={(v) => set("tempo", Number(v))} options={[60, 66, 72, 80, 88, 96, 108, 120].map((t) => ({ value: String(t), label: String(t) }))} />
            </span>
            <span className="row gap-8 t13">
              <span className="muted">Mesure</span>
              <InlineSelect label="Mesure" width={76} value={draft.meter} onChange={(v) => set("meter", v)} options={["2/4", "3/4", "4/4"].map((m) => ({ value: m, label: m }))} />
            </span>
            <span className="row gap-8 t13">
              <span className="muted">Tonalité</span>
              <InlineSelect label="Tonalité" width={130} value={draft.key} onChange={(v) => set("key", v)} options={[...new Set([draft.key, ...KEYS])].map((k) => ({ value: k, label: k }))} />
            </span>
            <span className="grow" />
            <span className="row gap-8 t13">
              <Toggle checked={draft.metronome} onChange={(v) => set("metronome", v)} label="Métronome" />
              Métronome
            </span>
          </div>

          <div className="wcard">
            <div className="canon-scroll">
              <div className="canon-grid" style={{ gridTemplateColumns: `72px ${widths.map((w) => `${String(w)}px`).join(" ")}` }}>
                <span />
                {Array.from({ length: columns }, (_, c) => (
                  <span key={c} className="t11 muted canon-num">
                    {c + 1}
                    {draft.fermatas.includes(c + 1) && <Icon name="fermata" size={14} style={{ color: "var(--teal-700)" }} label="Point d'orgue" />}
                  </span>
                ))}
                {canon.voices.map((v, vi) => (
                  <VoiceRow key={v.name} name={v.name} student={vi + 1 === draft.studentVoice} entry={v.entry} columns={columns} measures={draft.measures} wrong={wrong} selected={selected} editable={vi === 0} bg={VOICE_BG[vi] ?? "transparent"} onSelect={setSelected} />
                ))}
              </div>
              <div className="row gap-8 wrap mt-8" style={{ paddingLeft: 72 }}>
                {canon.voices.slice(1).map((v, i) => (
                  <Tag key={v.name} tone={i === 0 ? "peach" : "lilac"} style={{ borderLeft: `3px solid ${VOICE_LINE[i + 1] ?? "#999"}` }}>
                    Entrée {v.name.toLowerCase()} · m. {v.entry}
                  </Tag>
                ))}
              </div>
            </div>
            <div className="row gap-8 wrap" role="toolbar" aria-label={`Édition de la mesure ${String(selected + 1)}`} style={{ marginTop: 18 }}>
              {PALETTE.map((p) => (
                <button key={p.figure} type="button" className="ibtn dur" aria-label={`Ajouter : ${p.label}`} title={p.label} onClick={() => addFigure(p.figure)}>
                  <Illustration name={p.ill} width={p.w} height={30} />
                </button>
              ))}
              <span aria-hidden="true" style={{ width: 1, height: 30, background: "var(--ink-300)", margin: "0 6px" }} />
              <button type="button" className="wbtn sec sm" onClick={() => addFigure("r")}>
                Silence
              </button>
              <button type="button" className="wbtn sec sm" aria-pressed={draft.fermatas.includes(selected + 1)} onClick={toggleFermata}>
                <Icon name="fermata" size={16} />
                Point d'orgue
              </button>
              <button type="button" className="wbtn sec sm" onClick={() => editMeasure((m) => m.slice(0, -1))} disabled={!draft.measures[selected]?.length}>
                <Icon name="back" size={16} />
                Retirer la dernière figure
              </button>
              <button type="button" className="wbtn ghost sm" onClick={() => editMeasure(() => [])}>
                Vider la mesure {selected + 1}
              </button>
            </div>
            <div className="t11 muted2 mt-12" aria-live="polite">
              {wrong.length > 0 ? (
                <span className="red">
                  Mesure{wrong.length > 1 ? "s" : ""} {wrong.map((i) => i + 1).join(", ")} : {beatsPerMeasure} temps attendus.
                </span>
              ) : (
                <>Points d'orgue : {draft.fermatas.length ? draft.fermatas.map((f) => `m. ${String(f)}`).join(", ") : "aucun"}. Mesure sélectionnée : {selected + 1}. Hauteurs conservées pour le modèle mélodique.</>
              )}
            </div>
          </div>

          <div className="form-grid-4">
            <SelectField label="Voix de l'élève" value={String(draft.studentVoice)} onChange={(v) => set("studentVoice", Number(v))} options={canon.voices.map((v, i) => ({ value: String(i + 1), label: v.name }))} />
            <SelectField label="Voix jouées" value="auto" onChange={() => undefined} disabled options={[{ value: "auto", label: canon.voices.filter((_, i) => i + 1 !== draft.studentVoice).slice(0, 1).map((v) => v.name).join(", ") || "—" }]} />
            <SelectField label="Timbre" value={draft.timbre} onChange={(v) => set("timbre", v)} options={[...new Set([draft.timbre, ...TIMBRES])].map((t) => ({ value: t, label: t }))} />
            <SelectField label="Répétitions" value={String(draft.repeats)} onChange={(v) => set("repeats", Number(v))} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: String(n) }))} />
          </div>
        </div>

        <div className="col gap-16">
          <Card title="Source" actions={<Tag tone="grey">{canon.source}</Tag>}>
            <div className="source-scan" role="img" aria-label="Scan de la partition d'origine">
              <i />
              <i />
              <i />
            </div>
            <div className="t11 muted mt-8">Scan d'origine · pré-transcrit par reconnaissance optique, puis corrigé à la main</div>
          </Card>
          <Card title="Vérification">
            <div className="col gap-12 t13">
              <div className="row gap-8">
                <Avatar name={canon.enteredBy} tone="lilac" size={28} />
                <span>
                  Saisi par <b className="fw5">{canon.enteredBy}</b>
                  {isAuthor ? " (vous)" : ""} · {fmt.dayMonth(canon.enteredAt)}
                </span>
              </div>
              {canon.verification === "verified" ? (
                <Note tone="mint" icon="check">
                  Vérifié par {canon.reviewer} : le canon peut être publié depuis les recueils.
                </Note>
              ) : (
                <>
                  <Note tone="sand" icon="shield">
                    Un autre administrateur doit réécouter les voix et valider avant la publication.
                  </Note>
                  <AsyncButton className="wbtn pri" onClick={() => save({ verify: true })} disabled={isAuthor || dirty} title={isAuthor ? "Vous avez saisi ce canon : un autre administrateur doit le valider" : dirty ? "Enregistrez d'abord vos modifications" : undefined}>
                    <Icon name="shield" size={16} />
                    {isAuthor ? "Valider (autre administrateur)" : "Valider la saisie"}
                  </AsyncButton>
                  {isAuthor && (
                    <>
                      <SelectField label="Demander la vérification à" value={reviewer} onChange={setReviewer} options={REVIEWERS.filter((r) => r !== user.displayName).map((r) => ({ value: r, label: r }))} />
                      <AsyncButton className="wbtn sec" onClick={() => save({ requestReviewFrom: reviewer })} disabled={!reviewer || wrong.length > 0}>
                        <Icon name="mail" size={16} />
                        Envoyer la demande
                      </AsyncButton>
                    </>
                  )}
                </>
              )}
            </div>
          </Card>
        </div>
      </div>
    </Page>
  );
}

interface VoiceRowProps {
  name: string;
  student: boolean;
  entry: number;
  columns: number;
  measures: readonly (readonly Figure[])[];
  wrong: readonly number[];
  selected: number;
  editable: boolean;
  bg: string;
  onSelect: (i: number) => void;
}

function VoiceRow({ name, student, entry, columns, measures, wrong, selected, editable, bg, onSelect }: VoiceRowProps) {
  return (
    <>
      <span className="t12">
        <b className="fw5">{name}</b>
        {student && <span className="t11 teal" style={{ display: "block" }}>élève</span>}
      </span>
      {Array.from({ length: columns }, (_, c) => {
        const mi = c - (entry - 1);
        const m = measures[mi];
        const content = m?.map((f, k) =>
          f === "r" ? (
            <span key={k} className="t11 muted" aria-hidden="true">
              𝄽
            </span>
          ) : (
            <Illustration key={k} name={FIGURE_ILL[f].ill} width={FIGURE_ILL[f].w} height={28} style={{ color: "var(--ink-900)" }} />
          ),
        );
        const cls = `canon-cell ${m ? "" : "empty"} ${editable && mi === selected ? "sel" : ""} ${m && wrong.includes(mi) ? "bad" : ""}`;
        if (editable && m) {
          return (
            <button key={c} type="button" className={cls} style={{ background: bg }} aria-pressed={mi === selected} aria-label={`Mesure ${String(mi + 1)}`} onClick={() => onSelect(mi)}>
              {content}
            </button>
          );
        }
        return (
          <span key={c} className={cls} style={{ background: m ? bg : "transparent" }}>
            {content}
          </span>
        );
      })}
    </>
  );
}
