import { useRef, useState } from "react";
import { formatNote, midiNumber, noteName, parseNote, transposeDiatonic, type Note } from "@musikids/music-core/music/notes";
import { Staff, type StaffNote } from "@musikids/music-core/react/Staff";
import type { DictationParams } from "../../../services/api/contracts/admin";
import { audio } from "../../../services/audio/audio";
import { toast } from "../../../ui/components/feedback";
import { SelectField, TextField } from "../../../ui/components/fields";
import { Icon, Illustration, type IllustrationName } from "../../../ui/components/Icon";
import { Note as Callout } from "../../../ui/components/primitives";
import { Toggle } from "../../../ui/components/primitives";
import { abcToMelody, MAX_NOTES, melodyToAbc, musicXmlToMelody, type Beats, type MelodyNote } from "./melody";

const DURATIONS: { beats: Beats; label: string; figure: IllustrationName; w: number }[] = [
  { beats: 4, label: "Ronde", figure: "n-w", w: 16 },
  { beats: 2, label: "Blanche", figure: "n-h", w: 14 },
  { beats: 1, label: "Noire", figure: "n-q", w: 14 },
  { beats: 0.5, label: "Croche", figure: "n-8", w: 26 },
];
const KEYS = ["Do majeur", "Sol majeur", "Fa majeur", "Ré majeur", "La mineur"];
const RHYTHMS = ["Libre · noires et blanches", "Noires seulement", "Avec croches", "Avec rondes"];
const INSTRUMENTS = ["Piano", "Flûte", "Violon", "Guitare", "Clarinette"];
const durationLabel = (b: number) => DURATIONS.find((d) => d.beats === b)?.label.toLowerCase() ?? "";

interface Props {
  title: string;
  onTitle: (t: string) => void;
  params: DictationParams;
  onChange: (p: DictationParams) => void;
}

/** 11.3 Dictée saisie à la main sur la même portée que l'élève, synchronisée avec l'ABC. */
export function DictationEditor({ title, onTitle, params, onChange }: Props) {
  const [selected, setSelected] = useState(params.melody.length);
  const [duration, setDuration] = useState<Beats>(1);
  const [abc, setAbc] = useState(() => melodyToAbc(params.melody));
  const [abcError, setAbcError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const melody = params.melody;
  const set = <K extends keyof DictationParams>(key: K, value: DictationParams[K]) => onChange({ ...params, [key]: value });

  const setMelody = (next: MelodyNote[]) => {
    onChange({ ...params, melody: next });
    setAbc(melodyToAbc(next));
    setAbcError(null);
  };

  const place = (slot: number, note: Note) => {
    const value = formatNote(note);
    if (slot >= melody.length) {
      if (melody.length >= MAX_NOTES) return;
      setMelody([...melody, { note: value, beats: duration }]);
      setSelected(slot);
    } else {
      setMelody(melody.map((m, i) => (i === slot ? { ...m, note: value } : m)));
    }
    void audio.unlock().then(() => audio.playNote(midiNumber(note), undefined, 500));
  };

  const selectSlot = (slot: number) => {
    setSelected(slot);
    const current = melody[slot];
    if (current) setDuration(current.beats);
  };

  const shift = (steps: number) => {
    const current = melody[selected];
    if (!current) return;
    const next = transposeDiatonic(parseNote(current.note), steps);
    if (next.octave < 1 || next.octave > 7) return;
    place(selected, next);
  };

  const chooseDuration = (beats: Beats) => {
    setDuration(beats);
    if (melody[selected]) setMelody(melody.map((m, i) => (i === selected ? { ...m, beats } : m)));
  };

  const remove = () => {
    if (!melody[selected]) return;
    setMelody(melody.filter((_, i) => i !== selected));
    setSelected(Math.max(0, selected - 1));
  };

  const play = () => void audio.playBeats(melody.map((m) => [midiNumber(parseNote(m.note)), m.beats] as const), params.tempo, params.countIn ? 4 : 0);

  const onAbc = (text: string) => {
    setAbc(text);
    const result = abcToMelody(text);
    if ("error" in result) {
      setAbcError(result.error);
      return;
    }
    setAbcError(null);
    onChange({ ...params, melody: result.melody });
  };

  async function importFile(file: File | undefined) {
    if (!file) return;
    const result = await musicXmlToMelody(file);
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    setMelody(result.melody);
    setSelected(result.melody.length);
    toast.success(result.truncated ? `Importé : les ${String(MAX_NOTES)} premières notes ont été gardées` : `${String(result.melody.length)} notes importées`);
  }

  const staffNotes: (StaffNote | null)[] = melody.map((m, i) => ({
    note: parseNote(m.note),
    color: i === selected ? "var(--teal-600)" : i === 0 && params.firstGiven ? "#9AA5A5" : undefined,
  }));
  if (melody.length < MAX_NOTES) staffNotes.push(null);

  return (
    <div className="col gap-16">
      <Callout tone="mint" icon="info">
        Exercice <b>saisi à la main</b> : la mélodie est la même pour tous les élèves. La portée est le même composant que dans l'application (aimantation, lignes supplémentaires automatiques).
      </Callout>
      <div className="exercise-editor">
        <div className="col gap-16 min0">
          <div className="wcard col gap-12">
            <div className="row gap-8 wrap">
              <TextField label={<span className="sr-only">Titre</span>} value={title} onChange={onTitle} maxLength={80} className="grow" />
              <input ref={fileInput} type="file" accept=".musicxml,.xml,application/vnd.recordare.musicxml+xml,application/xml,text/xml" className="sr-only" aria-label="Fichier MusicXML" onChange={(e) => void importFile(e.target.files?.[0])} />
              <button type="button" className="wbtn sec" onClick={() => fileInput.current?.click()}>
                <Icon name="upload" size={16} />
                Importer MusicXML
              </button>
            </div>
            <div className="row gap-8 wrap" role="toolbar" aria-label="Édition de la mélodie">
              {DURATIONS.map((d) => (
                <button key={d.beats} type="button" className={`ibtn dur ${duration === d.beats ? "on" : ""}`} aria-pressed={duration === d.beats} aria-label={d.label} title={d.label} onClick={() => chooseDuration(d.beats)}>
                  <Illustration name={d.figure} width={d.w} height={30} />
                </button>
              ))}
              <span aria-hidden="true" style={{ width: 1, height: 30, background: "var(--ink-300)", margin: "0 6px" }} />
              <button type="button" className="ibtn bd" aria-label="Monter la note" onClick={() => shift(1)} disabled={!melody[selected]}>
                <Icon name="up" size={18} />
              </button>
              <button type="button" className="ibtn bd" aria-label="Descendre la note" onClick={() => shift(-1)} disabled={!melody[selected]}>
                <Icon name="down" size={18} />
              </button>
              <button
                type="button"
                className="ibtn bd"
                aria-label="Rejouer la note"
                disabled={!melody[selected]}
                onClick={() => {
                  const m = melody[selected];
                  if (m) void audio.unlock().then(() => audio.playNote(midiNumber(parseNote(m.note)), undefined, 600));
                }}
              >
                <Icon name="replay" size={18} />
              </button>
              <button type="button" className="ibtn bd" aria-label="Supprimer la note" onClick={remove} disabled={!melody[selected]}>
                <Icon name="trash" size={18} />
              </button>
              <span className="grow" />
              <button type="button" className="wbtn soft sm" onClick={play}>
                <Icon name="play" size={16} />
                Écouter
              </button>
            </div>
            <div style={{ overflowX: "auto", padding: "8px 0 0 6px" }}>
              <div style={{ minWidth: Math.max(360, staffNotes.length * 58) }}>
                <Staff clef="treble" notes={staffNotes} label="Mélodie de la dictée : touchez une colonne pour poser une note, flèches haut et bas pour la déplacer" guides activeSlot={selected} onPlace={place} onSelectSlot={selectSlot} />
              </div>
            </div>
            <ol className="melody-chips" aria-label="Notes de la mélodie">
              {melody.map((m, i) => (
                <li key={i}>
                  <button type="button" className={i === selected ? "on" : ""} aria-pressed={i === selected} onClick={() => selectSlot(i)}>
                    {noteName(parseNote(m.note), "latin")} · {durationLabel(m.beats)}
                    {i === 0 && params.firstGiven ? " · donnée" : ""}
                  </button>
                </li>
              ))}
            </ol>
            <TextField label="Saisie ABC (synchronisée avec la portée)" value={abc} onChange={onAbc} maxLength={500} className="mono" spellCheck={false} error={abcError} />
          </div>
          <div className="wcard">
            <div className="form-grid-4">
              <SelectField label="Tonalité" value={params.key} onChange={(v) => set("key", v)} options={KEYS.map((k) => ({ value: k, label: k }))} />
              <SelectField label="Tempo" value={String(params.tempo)} onChange={(v) => set("tempo", Number(v))} options={[48, 56, 60, 66, 72, 80, 88, 96, 108, 120].map((t) => ({ value: String(t), label: `${String(t)} à la noire` }))} />
              <SelectField label="Rythme" value={params.rhythm} onChange={(v) => set("rhythm", v)} options={[...new Set([params.rhythm, ...RHYTHMS])].map((r) => ({ value: r, label: r }))} />
              <SelectField label="Écoutes" value={String(params.listens)} onChange={(v) => set("listens", Number(v))} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: n === 1 ? "1 seule" : `${String(n)} (première comprise)` }))} />
              <SelectField label="Instrument" value={params.instrument} onChange={(v) => set("instrument", v)} options={[...new Set([params.instrument, ...INSTRUMENTS])].map((r) => ({ value: r, label: r }))} />
              <SelectField label="Poids hauteur / rythme" value={String(params.pitchWeight)} onChange={(v) => set("pitchWeight", Number(v))} options={[50, 60, 70, 75, 80, 90, 100].map((w) => ({ value: String(w), label: `${String(w)} % / ${String(100 - w)} %` }))} />
              <div className="row gap-16 wrap t13 span-2" style={{ paddingTop: 20 }}>
                <span className="row gap-8">
                  <Toggle checked={params.firstGiven} onChange={(v) => set("firstGiven", v)} label="Première note donnée" />
                  1ʳᵉ note donnée
                </span>
                <span className="row gap-8">
                  <Toggle checked={params.tonicChord} onChange={(v) => set("tonicChord", v)} label="Accord de tonique avant" />
                  Accord de tonique avant
                </span>
                <span className="row gap-8">
                  <Toggle checked={params.countIn} onChange={(v) => set("countIn", v)} label="Décompte" />
                  Décompte
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="sim">
          <b className="fw5 t12">Aperçu élève</b>
          <DictationPhone params={params} onPlay={play} />
        </div>
      </div>
    </div>
  );
}

function DictationPhone({ params, onPlay }: { params: DictationParams; onPlay: () => void }) {
  const first = params.melody[0];
  const shown = params.melody.slice(0, 4);
  return (
    <div className="phone">
      <div className="ph-top">
        <i />
      </div>
      <div className="ph-body" style={{ gap: 10 }}>
        <div className="row gap-8 wrap">
          <span className="chip-soft t11">Dictée mélodique</span>
          <span className="chip-soft t11">
            {params.key} · {params.melody.length} notes
          </span>
        </div>
        <b className="t15">Écoute, puis écris la mélodie</b>
        <div className="row gap-8">
          <button type="button" className="play-round" onClick={onPlay} aria-label="Écouter la mélodie">
            <Icon name="play" size={22} />
          </button>
          <div className="grow">
            <div className="t12 fw5">Écouter la mélodie</div>
            <div className="t11 muted">
              {params.listens > 1 ? `Encore ${String(params.listens - 1)} écoute${params.listens > 2 ? "s" : ""}` : "Une seule écoute"}
            </div>
          </div>
        </div>
        {params.firstGiven && first && <span className="chip-soft t11" style={{ background: "var(--sand-200)", color: "#8A5E10" }}>1ʳᵉ note : {noteName(parseNote(first.note), "latin")}</span>}
        <div style={{ background: "#fff", borderRadius: 12, padding: "6px 4px" }}>
          <Staff clef="treble" label="Portée de l'élève" guides notes={shown.map((m, i) => (i === 0 && params.firstGiven ? { note: parseNote(m.note), color: "#9AA5A5" } : null))} />
        </div>
        <p className="t11 muted center" style={{ margin: 0 }}>
          Touche la portée pour poser une note, glisse-la pour la monter ou la descendre.
        </p>
        <span className="wbtn pri sm" aria-hidden="true" style={{ marginTop: "auto" }}>
          Valider
        </span>
      </div>
    </div>
  );
}
