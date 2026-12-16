import { useCallback, useEffect, useId, useRef, useState } from "react";
import { FULL_PART, guessPart, MAX_ARRANGEMENT_FILE_BYTES, type Arrangement } from "@musikids/contracts/arrangements";
import { api, isApiError } from "../../../services/api";
import { useSession } from "../../../services/session/sessionStore";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Card, Empty, ErrorState, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { fmt } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isApiError(error, "unauthorized")) void useSession.getState().logout("expired");
    throw error;
  }
}

const ACCEPT = ".pdf,.musicxml,.xml,.mxl,.mp3,.wav,.ogg,.m4a,.flac,.webm,application/pdf,audio/*";
const KIND_LABELS = { pdf: "PDF", audio: "Audio", musicxml: "MusicXML" } as const;

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${String(Math.max(1, Math.round(bytes / 1024)))} ko`;
  return `${(bytes / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]/g, "-");
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface Pending {
  file: File;
  part: string;
}

/** Envoie les fichiers un par un (20 Mo au plus chacun) ; renvoie les noms refusés. */
async function sendFiles(id: string, files: readonly Pending[], onProgress: (done: number) => void): Promise<string[]> {
  const refused: string[] = [];
  for (const [i, p] of files.entries()) {
    try {
      await guarded(() => api.uploadArrangementFile(id, p.part.trim() || FULL_PART, p.file));
    } catch (error) {
      refused.push(`${p.file.name} (${error instanceof Error ? error.message : "refusé"})`);
    }
    onProgress(i + 1);
  }
  return refused;
}

/** Liste des fichiers choisis, chacun avec sa partie (devinée d'après son nom, modifiable). */
function FilePicker({ pending, onChange, parts }: { pending: Pending[]; onChange: (p: Pending[]) => void; parts: string[] }) {
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  return (
    <div className="mt-12">
      <label className="col gap-4">
        <span className="t-label">Fichiers (PDF, audio, MusicXML · 20 Mo au plus chacun)</span>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          aria-label="Fichiers de l'arrangement"
          onChange={(e) => {
            const chosen = [...(e.target.files ?? [])];
            onChange([...pending, ...chosen.map((file) => ({ file, part: guessPart(file.name) }))]);
            if (input.current) input.current.value = "";
          }}
        />
      </label>
      <datalist id={listId}>
        {[...new Set([FULL_PART, ...parts, ...pending.map((p) => p.part)])].map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {pending.length > 0 && (
        <table className="tbl mt-12">
          <thead>
            <tr>
              <th>Fichier</th>
              <th>Partie (instrument)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {pending.map((p, i) => (
              <tr key={`${p.file.name}-${String(i)}`}>
                <td>
                  {p.file.name} <span className="t-cap muted">· {formatSize(p.file.size)}</span>
                  {p.file.size > MAX_ARRANGEMENT_FILE_BYTES && <Tag tone="err">Trop lourd</Tag>}
                </td>
                <td>
                  <div className="input">
                  <input
                    list={listId}
                    value={p.part}
                    maxLength={60}
                    aria-label={`Partie de ${p.file.name}`}
                    onChange={(e) => onChange(pending.map((x, j) => (j === i ? { ...x, part: e.target.value } : x)))}
                  />
                  </div>
                </td>
                <td>
                  <button type="button" className="wbtn ghost" aria-label={`Retirer ${p.file.name}`} onClick={() => onChange(pending.filter((_, j) => j !== i))}>
                    <Icon name="close" size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * Arrangements : l'enseignant dépose l'arrangement complet (conducteur,
 * audio, MusicXML) et les parties de chaque instrument ; tous les
 * enseignants et élèves peuvent les télécharger en ZIP.
 */
export default function ArrangementsPage() {
  const [list, setList] = useState<Arrangement[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    guarded(() => api.getArrangements())
      .then((l) => alive && setList(l))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [version]);
  const reload = useCallback(() => {
    setFailed(false);
    setVersion((v) => v + 1);
  }, []);

  if (failed && !list) return <Page title="Arrangements"><ErrorState message="Impossible de charger les arrangements." onRetry={reload} /></Page>;
  if (!list) return <Page title="Arrangements"><PageSkeleton /></Page>;

  return (
    <Page title="Arrangements" crumb="Bibliothèque de l'orchestre, partagée avec les élèves et les enseignants">
      <UploadCard onDone={reload} />
      {list.length === 0 ? (
        <Empty icon="folder" title="Aucun arrangement pour le moment">
          Déposez un arrangement : l'ensemble (conducteur PDF, audio, MusicXML) et la partie de chaque instrument.
        </Empty>
      ) : (
        list.map((a) => <ArrangementCard key={a.id} arrangement={a} onChange={reload} />)
      )}
    </Page>
  );
}

function UploadCard({ onDone }: { onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [composer, setComposer] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [progress, setProgress] = useState<string | null>(null);

  async function upload() {
    const { id } = await guarded(() => api.createArrangement({ title, composer }));
    const refused = await sendFiles(id, pending, (n) => setProgress(`${String(n)}/${String(pending.length)}`));
    setProgress(null);
    if (refused.length) toast.error(`Fichiers refusés : ${refused.join(", ")}`);
    else toast.success(`Arrangement « ${title.trim()} » déposé avec ${String(pending.length)} fichier${pending.length > 1 ? "s" : ""}`);
    setTitle("");
    setComposer("");
    setPending([]);
    onDone();
  }

  return (
    <Card title="Déposer un arrangement" subtitle="Chaque fichier va dans une partie : « Arrangement complet » pour le conducteur et l'audio de l'ensemble, ou le nom de l'instrument. La partie est devinée d'après le nom du fichier.">
      <div className="row gap-12 mt-12" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
        <TextField label="Titre" value={title} onChange={setTitle} maxLength={120} placeholder="Minuit, chrétiens" />
        <TextField label="Compositeur ou arrangeur (facultatif)" value={composer} onChange={setComposer} maxLength={80} />
      </div>
      <FilePicker pending={pending} onChange={setPending} parts={[]} />
      <div className="row gap-12 mt-12" style={{ alignItems: "center" }}>
        <AsyncButton className="wbtn pri" disabled={!title.trim() || !pending.length} onClick={upload}>
          <Icon name="upload" size={16} /> Déposer l'arrangement
        </AsyncButton>
        {progress && <span className="t-cap muted">Envoi {progress}…</span>}
      </div>
    </Card>
  );
}

function ArrangementCard({ arrangement: a, onChange }: { arrangement: Arrangement; onChange: () => void }) {
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [progress, setProgress] = useState<string | null>(null);

  async function download(partKey?: string, partName?: string) {
    const blob = await guarded(() => api.downloadArrangement(a.id, partKey));
    save(blob, partName ? `${a.title} - ${partName}.zip` : `${a.title}.zip`);
  }

  async function add() {
    const refused = await sendFiles(a.id, pending, (n) => setProgress(`${String(n)}/${String(pending.length)}`));
    setProgress(null);
    if (refused.length) toast.error(`Fichiers refusés : ${refused.join(", ")}`);
    else toast.success("Fichiers ajoutés");
    setPending([]);
    setAdding(false);
    onChange();
  }

  async function remove() {
    if (!(await confirmAction({ title: "Supprimer l'arrangement ?", message: `« ${a.title} » et ses ${String(a.parts.reduce((s, p) => s + p.files.length, 0))} fichiers ne seront plus téléchargeables.`, confirmLabel: "Supprimer", danger: true }))) return;
    await guarded(() => api.deleteArrangement(a.id));
    toast.success("Arrangement supprimé");
    onChange();
  }

  async function removeFile(fileId: string, name: string) {
    if (!(await confirmAction({ title: "Retirer ce fichier ?", message: name, confirmLabel: "Retirer", danger: true }))) return;
    await guarded(() => api.deleteArrangementFile(a.id, fileId));
    onChange();
  }

  return (
    <Card
      title={a.title}
      subtitle={[a.composer, `déposé par ${a.teacher}`, fmt.shortDate(a.createdAt), formatSize(a.size)].filter(Boolean).join(" · ")}
      actions={
        <>
          <AsyncButton className="wbtn pri" disabled={!a.parts.length} onClick={() => download()}>
            <Icon name="download" size={16} /> Tout télécharger (ZIP)
          </AsyncButton>
          {a.mine && (
            <>
              <button type="button" className="wbtn" onClick={() => setAdding((v) => !v)}>
                <Icon name="plus" size={16} /> Ajouter des fichiers
              </button>
              <AsyncButton className="wbtn ghost" onClick={remove} title="Supprimer l'arrangement">
                <Icon name="trash" size={16} />
              </AsyncButton>
            </>
          )}
        </>
      }
    >
      {a.parts.length === 0 && <p className="t-cap muted mt-8">Aucun fichier.</p>}
      <table className="tbl mt-8">
        <tbody>
          {a.parts.map((p) => (
            <tr key={p.key} data-part={p.key}>
              <td style={{ width: "28%" }}>
                <b>{p.name}</b>
              </td>
              <td>
                <div className="row gap-8" style={{ flexWrap: "wrap" }}>
                  {p.files.map((f) => (
                    <span key={f.id} className="row gap-4" style={{ alignItems: "center" }}>
                      <Tag tone={f.kind === "pdf" ? "peach" : f.kind === "audio" ? "lilac" : "info"}>{KIND_LABELS[f.kind]}</Tag>
                      <span className="t-cap">{f.name}</span>
                      {a.mine && (
                        <button type="button" className="wbtn ghost" style={{ padding: "0 4px" }} aria-label={`Retirer ${f.name}`} onClick={() => void removeFile(f.id, f.name)}>
                          <Icon name="close" size={12} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </td>
              <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                <AsyncButton className="wbtn" onClick={() => download(p.key, p.name)} title={`Télécharger la partie ${p.name}`}>
                  <Icon name="download" size={14} /> ZIP de la partie
                </AsyncButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {adding && (
        <div className="mt-12">
          <FilePicker pending={pending} onChange={setPending} parts={a.parts.map((p) => p.name)} />
          <div className="row gap-12 mt-12" style={{ alignItems: "center" }}>
            <AsyncButton className="wbtn pri" disabled={!pending.length} onClick={add}>
              <Icon name="upload" size={16} /> Envoyer
            </AsyncButton>
            {progress && <span className="t-cap muted">Envoi {progress}…</span>}
          </div>
        </div>
      )}
    </Card>
  );
}
