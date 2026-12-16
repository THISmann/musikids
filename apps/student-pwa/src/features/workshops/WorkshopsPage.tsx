import { useState } from "react";
import { Link } from "react-router";
import type { WorkshopTheme } from "../../services/api/contracts";
import { ButtonLink } from "../../ui/components/Button";
import { Chip } from "../../ui/components/controls";
import { ArchArt } from "../shared/ArchArt";
import { ErrorState, LoadingState } from "../shared/states";
import { useWorkshops } from "../shared/useLearningData";

type Filter = "all" | WorkshopTheme["category"];

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: "all", label: "Tous" },
  { value: "ear", label: "Oreille" },
  { value: "rhythm", label: "Rythme" },
  { value: "reading", label: "Lecture" },
];

/** 3.8 Ateliers : libres, sans verrou ni ordre imposé. */
export function WorkshopsPage() {
  const { workshops, status, retry } = useWorkshops();
  const [filter, setFilter] = useState<Filter>("all");
  const visible = workshops?.filter((w) => filter === "all" || w.category === filter) ?? [];

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head" style={{ alignItems: "flex-start" }}>
          <div>
            <h1 className="t-h1">Ateliers</h1>
            <p className="t-cap muted" style={{ maxWidth: 280 }}>
              Libre : choisis l'exercice que tu veux, quand tu veux.
            </p>
          </div>
          <ButtonLink to="/metronome" variant="soft" icon="clock">
            Métronome
          </ButtonLink>
        </header>
        <div className="chips mt-16" role="group" aria-label="Filtrer les ateliers">
          {FILTERS.map((f) => (
            <Chip key={f.value} selected={filter === f.value} onToggle={() => setFilter(f.value)}>
              {f.label}
            </Chip>
          ))}
        </div>

        {status === "error" && !workshops && <ErrorState onRetry={retry} />}
        {!workshops && status !== "error" && <LoadingState />}
        {workshops && (
          <ul className="arch-grid" style={{ listStyle: "none", paddingTop: 12 }}>
            {visible.map((w) => (
              <li key={w.id}>
                <Link to={`/ateliers/${w.id}`} className="arch-card">
                  <ArchArt art={w.illustration} color={w.color} height={84} />
                  <span className="t-label mt-8">{w.name}</span>
                  <span className="t-cap muted">{w.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
