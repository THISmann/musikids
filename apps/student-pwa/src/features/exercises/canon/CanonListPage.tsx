import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useContent } from "../../../services/content/contentStore";
import { useBests } from "../../../services/progress/bests";
import { Stars } from "../../../ui/components/controls";
import { Icon } from "../../../ui/components/Icon";
import { TopBar } from "../../../ui/components/TopBar";
import { ErrorState, LoadingState } from "../../shared/states";

const SEARCH_FROM = 8;

/** Recueil de canons : toutes les partitions MusicXML lues par le serveur. */
export default function CanonListPage() {
  const scores = useContent((s) => s.scores);
  const load = useContent((s) => s.loadScores);
  const bests = useBests();
  const [query, setQuery] = useState("");
  // Relu à chaque visite : un fichier déposé entre-temps apparaît tout de suite.
  useEffect(() => void load(true), [load]);

  const wanted = query.trim().toLocaleLowerCase("fr");
  const visible = scores.data?.filter((s) => `${s.number ?? ""} ${s.title} ${s.composer ?? ""}`.toLocaleLowerCase("fr").includes(wanted)) ?? [];

  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <TopBar fallback="/ateliers/rythme" />
        <h1 className="t-h1 mt-8">Canons</h1>
        <p className="t-body muted mt-8">Écoute la mélodie, suis la portée, puis entre quand c'est ton tour.</p>
        <Link to="/exercice/canon/rythme" className="card row gap-12 mt-16" style={{ textDecoration: "none" }}>
          <span className="avatar a-sand" aria-hidden="true">
            <Icon name="music" />
          </span>
          <span className="grow">
            <b className="t-label">Pour commencer : le canon rythmique</b>
            <span className="t-cap muted" style={{ display: "block" }}>
              Deux mesures à frapper, voix 2
            </span>
          </span>
          <Icon name="play" size="sm" />
        </Link>
        {scores.status === "error" && !scores.data && <ErrorState onRetry={() => void load(true)} text="Impossible de charger les canons." />}
        {!scores.data && scores.status !== "error" && <LoadingState />}
        {scores.data && (
          <>
            {scores.data.length > SEARCH_FROM && (
              <input className="input mt-16" type="search" value={query} placeholder="Chercher un titre ou un numéro" aria-label="Chercher un canon" onChange={(e) => setQuery(e.target.value)} />
            )}
            <ul className="mt-8" style={{ listStyle: "none" }}>
              {visible.map((s) => {
                const best = bests[`canon:${s.id}`];
                return (
                  <li key={s.id}>
                    <Link to={`/exercice/canon/${s.id}`} className="list-row">
                      <span className="avatar a-mint" aria-hidden="true">
                        {s.number ?? <Icon name="music" />}
                      </span>
                      <span className="meta">
                        <b>{s.title}</b>
                        <span>
                          {s.composer ? `${s.composer} · ` : ""}
                          {s.voices} voix · {s.time.beats}/{s.time.beatType} · {s.measures} mesures
                        </span>
                      </span>
                      {best && <Stars value={best.stars} max={3} size={14} />}
                      <span className="icon-btn primary" style={{ width: 36, height: 36 }} aria-hidden="true">
                        <Icon name="play" size="sm" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {!visible.length && <p className="t-body muted mt-24 center">Aucun canon trouvé.</p>}
          </>
        )}
      </div>
    </main>
  );
}
