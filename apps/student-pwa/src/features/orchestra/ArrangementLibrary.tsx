import { useEffect, useState } from "react";
import type { Arrangement } from "@musikids/contracts/arrangements";
import { api } from "../../services/api";
import { Button } from "../../ui/components/Button";
import { ErrorState, LoadingState } from "../shared/states";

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

/** Bibliothèque d'arrangements : tout l'arrangement, ou la partie d'un instrument, en ZIP. */
export function ArrangementLibrary() {
  const [list, setList] = useState<Arrangement[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .getArrangements()
      .then((l) => alive && setList(l))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [attempt]);

  async function download(key: string, run: () => Promise<Blob>, name: string) {
    setBusy(key);
    setError(null);
    try {
      save(await run(), name);
    } catch {
      setError("Le téléchargement n'a pas abouti. Vérifie ta connexion et réessaie.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="library-title" className="mt-32">
      <h2 id="library-title" className="t-h2">
        Arrangements à télécharger
      </h2>
      <p className="t-cap muted mt-4">Partitions PDF, audio et MusicXML déposés par les professeurs : tout l'arrangement, ou seulement la partie de ton instrument.</p>
      {error && (
        <p className="t-cap mt-8" role="alert" style={{ color: "#b4235a" }}>
          {error}
        </p>
      )}
      {failed && !list && <ErrorState onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }} text="Impossible de charger les arrangements." />}
      {!list && !failed && <LoadingState />}
      {list && list.length === 0 && <p className="t-body muted mt-12">Aucun arrangement pour le moment.</p>}
      {list?.map((a) => (
        <article key={a.id} className="card mt-12" data-arrangement={a.id}>
          <div className="row between gap-12" style={{ flexWrap: "wrap" }}>
            <div>
              <h3 className="t-label">{a.title}</h3>
              <div className="t-cap muted">
                {[a.composer, a.teacher, formatSize(a.size)].filter(Boolean).join(" · ")}
              </div>
            </div>
            <Button variant="pill" disabled={busy !== null} onClick={() => void download(`${a.id}:all`, () => api.downloadArrangement(a.id), `${a.title}.zip`)}>
              {busy === `${a.id}:all` ? "Préparation…" : "Tout télécharger (ZIP)"}
            </Button>
          </div>
          <ul className="mt-8" style={{ listStyle: "none" }}>
            {a.parts.map((p) => (
              <li key={p.key} className="row between gap-8" style={{ padding: "8px 0", borderTop: "1px solid var(--ink-100)", flexWrap: "wrap" }}>
                <span className="grow">
                  <b className="t-body">{p.name}</b>
                  <span className="t-cap muted" style={{ display: "block" }}>
                    {p.files.map((f) => KIND_LABELS[f.kind]).filter((k, i, all) => all.indexOf(k) === i).join(" · ")} · {p.files.length} fichier{p.files.length > 1 ? "s" : ""}
                  </span>
                </span>
                <Button
                  variant="outline"
                  disabled={busy !== null}
                  aria-label={`Télécharger la partie ${p.name}`}
                  onClick={() => void download(`${a.id}:${p.key}`, () => api.downloadArrangement(a.id, p.key), `${a.title} - ${p.name}.zip`)}
                >
                  {busy === `${a.id}:${p.key}` ? "Préparation…" : "ZIP"}
                </Button>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </section>
  );
}
