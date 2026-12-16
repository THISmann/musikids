import { useEffect, useState } from "react";
import { Link } from "react-router";
import type { StudentOrchestraSummary } from "@musikids/contracts/orchestra";
import { api } from "../../services/api";
import { ProgressBar } from "../../ui/components/controls";
import { Icon } from "../../ui/components/Icon";
import { ArrangementLibrary } from "./ArrangementLibrary";
import { plural } from "../shared/format";
import { ErrorState, LoadingState } from "../shared/states";

/** Orchestre : les partitions dont le professeur a attribué une partie à l'élève. */
export default function OrchestraListPage() {
  const [list, setList] = useState<StudentOrchestraSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .getOrchestra()
      .then((l) => alive && setList(l))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [attempt]);
  const load = () => {
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <div>
            <div className="t-cap muted">Jouer ensemble</div>
            <h1 className="t-h1">Orchestre</h1>
          </div>
        </header>
        <p className="t-body muted mt-8">Ta partie dans les morceaux de l'orchestre : suis-la avec le métronome, puis enregistre-la ligne par ligne.</p>
        <p className="t-cap mt-8">
          Un fichier MusicXML à toi ? <Link to="/lecteur">Ouvre-le dans le lecteur</Link> pour le voir, le transposer et l'écouter.
        </p>

        {failed && !list && <ErrorState onRetry={load} text="Impossible de charger tes partitions." />}
        {!list && !failed && <LoadingState />}
        {list && list.length === 0 && (
          <div className="tile a-grey col gap-12 mt-24 center" style={{ padding: 24, alignItems: "center" }}>
            <Icon name="music" size="lg" style={{ color: "var(--ink-600)" }} />
            <p className="t-body">Ton professeur ne t'a pas encore donné de partie. Elle apparaîtra ici.</p>
          </div>
        )}
        {list && list.length > 0 && (
          <ul className="mt-16" style={{ listStyle: "none" }}>
            {list.map((s) => {
              const lines = Math.max(1, s.lines);
              const done = Math.min(lines, s.takes);
              return (
                <li key={s.id}>
                  <Link to={`/orchestre/${s.id}`} className="list-row">
                    <span className="avatar a-lilac" aria-hidden="true">
                      <Icon name="music" />
                    </span>
                    <span className="meta grow">
                      <b>{s.title}</b>
                      <span>
                        {s.partName} · {s.teacher} · {plural(s.measures, "mesure")}
                      </span>
                      <ProgressBar value={done / lines} className="teal mt-8" label={`${String(done)} lignes enregistrées sur ${String(lines)}`} />
                    </span>
                    <span className="t-cap muted" style={{ whiteSpace: "nowrap" }}>
                      {done}/{lines} lignes
                    </span>
                    <span className="icon-btn primary" style={{ width: 36, height: 36 }} aria-hidden="true">
                      <Icon name="play" size="sm" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <ArrangementLibrary />
      </div>
    </main>
  );
}
