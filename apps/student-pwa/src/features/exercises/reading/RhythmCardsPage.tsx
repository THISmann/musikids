import { Link } from "react-router";
import { RHYTHM_TABLE } from "@musikids/music-core/music/rhythmTable";
import { useBests } from "../../../services/progress/bests";
import { Icon } from "../../../ui/components/Icon";
import { TopBar } from "../../../ui/components/TopBar";
import { LINE_PASSED, lineBestId } from "./rhythmReading";

/** Lecture rythmique : choix d'une des 15 cartes du tableau métrorythmique. */
export default function RhythmCardsPage() {
  const bests = useBests();
  return (
    <main id="main" className="exercise bg-soft">
      <div className="content">
        <TopBar fallback="/ateliers/rythme" />
        <h1 className="t-h1 mt-8">Lecture rythmique</h1>
        <p className="t-body muted mt-8">Choisis une carte, lis la ligne dans ta tête, puis frappe-la avec le métronome.</p>
        <ul className="mt-16" style={{ listStyle: "none" }}>
          {RHYTHM_TABLE.map((c) => {
            const todo = c.lines.filter((l) => (bests[lineBestId(l.id)]?.best ?? 0) < LINE_PASSED);
            const passed = c.lines.length - todo.length;
            return (
              <li key={c.card}>
                <Link to={`/exercice/lecture-rythmique/${c.card}?ligne=${todo[0]?.number ?? 1}`} className="list-row">
                  <span className={`avatar ${c.hands === 2 ? "a-peach" : "a-lilac"}`} aria-hidden="true">
                    {c.card}
                  </span>
                  <span className="meta">
                    <b>{c.title}</b>
                    <span>
                      {c.detail} · {c.ages}
                      <br />
                      {passed ? `${passed}/${c.lines.length} lignes réussies` : `${c.lines.length} lignes`}
                    </span>
                  </span>
                  <span className="icon-btn primary" style={{ width: 36, height: 36 }} aria-hidden="true">
                    <Icon name={todo.length ? "play" : "check"} size="sm" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
