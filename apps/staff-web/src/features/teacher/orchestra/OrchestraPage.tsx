import { useCallback, useEffect, useRef, useState } from "react";
import { type OrchestraStudent, type TeacherOrchestra, type TeacherOrchestraScore } from "@musikids/contracts/orchestra";
import { api, isApiError } from "../../../services/api";
import { useSession } from "../../../services/session/sessionStore";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { SelectField, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Card, Empty, ErrorState, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { fmt, INSTRUMENT_LABELS, LEVEL_LABELS, plural } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

/** Un appel refusé pour session expirée renvoie à l'écran de connexion. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isApiError(error, "unauthorized")) void useSession.getState().logout("expired");
    throw error;
  }
}

/**
 * Orchestre : l'enseignant dépose une partition MusicXML, attribue une
 * partie à chaque élève, puis écoute les prises enregistrées ligne par ligne.
 */
export default function OrchestraPage() {
  const [data, setData] = useState<TeacherOrchestra | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    guarded(() => api.getOrchestra())
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [version]);
  const reload = useCallback(() => {
    setFailed(false);
    setVersion((v) => v + 1);
  }, []);

  if (failed && !data) return <Page title="Orchestre"><ErrorState message="Impossible de charger l'orchestre." onRetry={reload} /></Page>;
  if (!data) return <Page title="Orchestre"><PageSkeleton /></Page>;

  return (
    <Page title="Orchestre" crumb="Partitions et parties des élèves">
      <UploadCard onDone={reload} />
      {data.scores.length === 0 ? (
        <Empty icon="music" title="Aucune partition pour le moment">
          Déposez une partition MusicXML : chaque partie (instrument) pourra être attribuée à un ou plusieurs élèves.
        </Empty>
      ) : (
        data.scores.map((score) => <ScoreCard key={score.id} score={score} students={data.students} onChange={reload} />)
      )}
    </Page>
  );
}

function UploadCard({ onDone }: { onDone: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function upload() {
    const [first, ...others] = files;
    if (!first) return;
    const { id } = await guarded(() => api.uploadOrchestraScore(first, title));
    for (const file of others) await guarded(() => api.addOrchestraParts(id, file));
    toast.success(files.length > 1 ? `Partition déposée avec ${String(files.length)} fichiers` : `Partition « ${title.trim() || first.name} » déposée`);
    setFiles([]);
    setTitle("");
    if (input.current) input.current.value = "";
    onDone();
  }

  return (
    <Card
      title="Déposer une partition"
      subtitle="Un fichier MusicXML non compressé (.musicxml ou .xml, 4 Mo au plus) par partie, ou un seul fichier avec toutes les parties. Sélectionnez plusieurs fichiers pour les réunir dans la même partition."
    >
      <div className="row gap-12 mt-12" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
        <label className="col gap-4">
          <span className="t-label">Fichiers</span>
          <input ref={input} type="file" multiple accept={MUSICXML_ACCEPT} aria-label="Fichiers MusicXML" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </label>
        <TextField label="Titre (facultatif)" value={title} onChange={setTitle} maxLength={120} placeholder="Repris du fichier si vide" />
        <AsyncButton className="wbtn pri" disabled={!files.length} onClick={upload}>
          <Icon name="upload" size={16} /> Déposer
        </AsyncButton>
      </div>
      {files.length > 1 && <div className="t-cap muted mt-8">{files.length} fichiers : {files.map((f) => f.name).join(", ")}</div>}
    </Card>
  );
}

const MUSICXML_ACCEPT = ".musicxml,.xml,application/vnd.recordare.musicxml+xml,application/xml,text/xml";

function ScoreCard({ score, students, onChange }: { score: TeacherOrchestraScore; students: OrchestraStudent[]; onChange: () => void }) {
  const saved = Object.fromEntries(score.assignments.map((a) => [a.studentId, String(a.part)]));
  const [draft, setDraft] = useState<Record<string, string>>(saved);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPart, setBulkPart] = useState(String(score.parts[0]?.index ?? 0));
  const [classFilter, setClassFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const addInput = useRef<HTMLInputElement>(null);
  const classes = [...new Set(students.map((s) => s.className))];
  const levels = [...new Set(students.map((s) => s.level))];
  const visible = students.filter((s) => (!classFilter || s.className === classFilter) && (!levelFilter || s.level === levelFilter));
  const assigned = score.assignments.length;
  const name = (id: string) => students.find((s) => s.id === id)?.firstName ?? "Élève";
  const dirty = students.some((s) => (draft[s.id] ?? "") !== (saved[s.id] ?? ""));
  const allVisible = visible.length > 0 && visible.every((s) => selected.has(s.id));

  function toggle(id: string, on: boolean) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function applyToSelection(part: string) {
    setDraft((d) => ({ ...d, ...Object.fromEntries([...selected].map((id) => [id, part])) }));
    setSelected(new Set());
  }

  async function save() {
    const assignments = Object.entries(draft)
      .filter(([, part]) => part !== "")
      .map(([studentId, part]) => ({ studentId, part: Number(part) }));
    const changed = score.assignments.filter((a) => draft[a.studentId] !== String(a.part) && score.takes.some((t) => t.studentId === a.studentId));
    if (changed.length && !(await confirmAction({ title: "Changer de partie ?", message: `Les enregistrements de ${changed.map((c) => name(c.studentId)).join(", ")} seront effacés : ils ne correspondent plus à la nouvelle partie.`, confirmLabel: "Changer" }))) return;
    await guarded(() => api.setOrchestraAssignments(score.id, { assignments }));
    toast.success(`Parties attribuées à ${plural(assignments.length, "élève")}`);
    onChange();
  }

  async function addParts(list: FileList | null) {
    if (!list?.length) return;
    try {
      for (const file of list) await guarded(() => api.addOrchestraParts(score.id, file));
      toast.success(`${plural(list.length, "fichier")} ajouté${list.length > 1 ? "s" : ""} à « ${score.title} »`);
      onChange();
    } catch (error) {
      toast.error(error);
    } finally {
      if (addInput.current) addInput.current.value = "";
    }
  }

  async function remove() {
    if (!(await confirmAction({ title: "Supprimer la partition ?", message: `« ${score.title} » et tous les enregistrements des élèves seront supprimés.`, confirmLabel: "Supprimer", danger: true }))) return;
    await guarded(() => api.deleteOrchestraScore(score.id));
    toast.success("Partition supprimée");
    onChange();
  }

  const partOptions = [{ value: "", label: "— Aucune" }, ...score.parts.map((p) => ({ value: String(p.index), label: p.name }))];
  const countFor = (index: number) => Object.values(draft).filter((v) => v === String(index)).length;

  return (
    <Card
      className="mt-16"
      title={score.title}
      subtitle={`${plural(score.parts.length, "partie")} · ${plural(assigned, "élève")} · déposée le ${fmt.dayMonth(score.createdAt)}`}
      actions={
        <>
          <input ref={addInput} type="file" multiple hidden accept={MUSICXML_ACCEPT} aria-label={`Ajouter une partie à ${score.title}`} onChange={(e) => void addParts(e.target.files)} />
          <button type="button" className="wbtn sec" onClick={() => addInput.current?.click()}>
            <Icon name="plus" size={16} /> Ajouter une partie
          </button>
          <AsyncButton className="wbtn sec" onClick={remove}>
            <Icon name="trash" size={16} /> Supprimer
          </AsyncButton>
        </>
      }
    >
      <div className="row gap-8 mt-8" style={{ flexWrap: "wrap" }}>
        {score.parts.map((p) => (
          <Tag key={p.index} tone="info" icon="music">
            {p.name} · {plural(p.measures, "mesure")} · {plural(p.lines, "ligne")} à jouer · {plural(countFor(p.index), "élève")}
          </Tag>
        ))}
      </div>

      <details className="mt-16" open={assigned === 0 || dirty}>
        <summary className="t-label" style={{ cursor: "pointer" }}>
          Attribuer les parties aux élèves
        </summary>
        {students.length === 0 ? (
          <Note>Aucun élève dans vos classes : ajoutez des élèves à une classe pour leur attribuer une partie.</Note>
        ) : (
          <>
            <div className="row gap-12 mt-12" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
              <SelectField label="Classe" value={classFilter} onChange={setClassFilter} options={[{ value: "", label: "Toutes les classes" }, ...classes.map((c) => ({ value: c, label: c }))]} />
              <SelectField label="Niveau" value={levelFilter} onChange={setLevelFilter} options={[{ value: "", label: "Tous les niveaux" }, ...levels.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))]} />
              <SelectField label="Partie à attribuer" value={bulkPart} onChange={setBulkPart} options={score.parts.map((p) => ({ value: String(p.index), label: p.name }))} />
              <button type="button" className="wbtn pri" disabled={!selected.size} onClick={() => applyToSelection(bulkPart)}>
                <Icon name="check" size={16} /> Attribuer à la sélection ({selected.size})
              </button>
              <button type="button" className="wbtn sec" disabled={!selected.size} onClick={() => applyToSelection("")}>
                Retirer la partie
              </button>
            </div>
            <div className="tbl-wrap mt-12">
              <table className="tbl">
                <thead>
                  <tr>
                    <th style={{ width: 36 }}>
                      <input
                        type="checkbox"
                        className="cb"
                        aria-label="Sélectionner tous les élèves affichés"
                        checked={allVisible}
                        onChange={(e) => {
                          for (const s of visible) toggle(s.id, e.target.checked);
                        }}
                      />
                    </th>
                    <th>Élève</th>
                    <th>Âge</th>
                    <th>Niveau</th>
                    <th>Instrument</th>
                    <th>Classe</th>
                    <th>Partie</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <input type="checkbox" className="cb" aria-label={`Sélectionner ${s.firstName}`} checked={selected.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} />
                      </td>
                      <td>
                        <b>{s.firstName}</b>
                      </td>
                      <td>{s.age} ans</td>
                      <td>{LEVEL_LABELS[s.level]}</td>
                      <td>{s.instrument === "none" ? "Formation musicale" : INSTRUMENT_LABELS[s.instrument]}</td>
                      <td className="muted">{s.className}</td>
                      <td>
                        <select aria-label={`Partie de ${s.firstName}`} value={draft[s.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value }))}>
                          {partOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row gap-12 mt-12" style={{ alignItems: "center" }}>
              <AsyncButton className="wbtn pri" disabled={!dirty} onClick={save}>
                <Icon name="check" size={16} /> Enregistrer les attributions
              </AsyncButton>
              {dirty && <span className="t-cap muted">Modifications non enregistrées</span>}
            </div>
          </>
        )}
      </details>

      <Takes score={score} name={name} />
    </Card>
  );
}

/** Prises des élèves, par élève et par ligne. */
function Takes({ score, name }: { score: TeacherOrchestraScore; name: (id: string) => string }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const player = useRef<{ audio: HTMLAudioElement; url: string } | null>(null);

  const stop = useCallback(() => {
    if (!player.current) return;
    player.current.audio.pause();
    URL.revokeObjectURL(player.current.url);
    player.current = null;
    setPlaying(null);
  }, []);
  useEffect(() => stop, [stop]);

  async function play(takeId: string) {
    if (playing === takeId) {
      stop();
      return;
    }
    stop();
    try {
      const blob = await guarded(() => api.getOrchestraTakeAudio(score.id, takeId));
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      player.current = { audio, url };
      setPlaying(takeId);
      audio.addEventListener("ended", stop, { once: true });
      await audio.play();
    } catch (error) {
      stop();
      toast.error(error);
    }
  }

  if (!score.assignments.length) return null;
  return (
    <div className="mt-16">
      <h4 className="t-label">Enregistrements des élèves</h4>
      <ul className="col gap-8 mt-8" style={{ listStyle: "none" }}>
        {score.assignments.map((a) => {
          const part = score.parts[a.part];
          const lines = part?.lines ?? 0;
          const takes = score.takes.filter((t) => t.studentId === a.studentId);
          return (
            <li key={a.studentId} className="row gap-12" style={{ flexWrap: "wrap", alignItems: "center" }}>
              <b style={{ minWidth: 110 }}>{name(a.studentId)}</b>
              <span className="muted t-cap" style={{ minWidth: 140 }}>
                {part?.name} · {takes.length}/{lines} lignes
              </span>
              {takes.length === 0 ? (
                <span className="muted t-cap">Pas encore d'enregistrement</span>
              ) : (
                takes.map((t) => (
                  <button key={t.id} type="button" className="wbtn sec sm" aria-pressed={playing === t.id} onClick={() => void play(t.id)} title={`Enregistré le ${fmt.dateTime(t.createdAt)}`}>
                    <Icon name={playing === t.id ? "stop" : "play"} size={14} /> Mes. {t.fromMeasure}–{t.toMeasure} · {Math.round(t.durationMs / 1000)} s
                  </button>
                ))
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
