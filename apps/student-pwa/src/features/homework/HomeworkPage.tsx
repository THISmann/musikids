import { useState } from "react";
import { Link } from "react-router";
import type { ClassItem } from "../../services/api/contracts";
import { useOutbox } from "../../services/storage/outbox";
import { Segmented } from "../../ui/components/controls";
import { Icon } from "../../ui/components/Icon";
import { itemLink } from "../classes/classItems";
import { ArchArt } from "../shared/ArchArt";
import { dueLabel } from "../shared/format";
import { ErrorState, LoadingState } from "../shared/states";
import { useClasses } from "../shared/useLearningData";

type Tab = "todo" | "submitted" | "graded";
const HOMEWORK_KINDS: readonly ClassItem["kind"][] = ["homework", "recording", "series"];

/** 5.4 Mes devoirs : à faire, rendus, corrigés. */
export default function HomeworkPage() {
  const { classes, status, retry } = useClasses();
  const pending = useOutbox((s) => s.pending);
  const [tab, setTab] = useState<Tab>("todo");

  const items = classes?.flatMap((c) => c.items.filter((i) => HOMEWORK_KINDS.includes(i.kind))) ?? [];
  const byTab = (t: Tab) => items.filter((i) => i.status === t);
  const todoCount = byTab("todo").length;

  return (
    <main id="main" className="screen bg-soft">
      <div className="content">
        <header className="page-head">
          <h1 className="t-h1">Mes devoirs</h1>
        </header>
        <Segmented
          label="Filtrer les devoirs"
          className="mt-12"
          value={tab}
          onChange={setTab}
          options={[
            { value: "todo", label: `À faire · ${todoCount}` },
            { value: "submitted", label: "Rendus" },
            { value: "graded", label: "Corrigés" },
          ]}
        />
        {pending > 0 && (
          <div className="notice amber mt-16" role="status">
            <Icon name="clock" size="sm" />
            <span>
              {pending} devoir{pending > 1 ? "s" : ""} en attente d'envoi : ils partiront dès le retour du réseau.
            </span>
          </div>
        )}

        {status === "error" && !classes && <ErrorState onRetry={retry} />}
        {!classes && status !== "error" && <LoadingState />}

        <ul className="col gap-12 mt-16" style={{ listStyle: "none" }}>
          {byTab(tab).map((item) => (
            <li key={item.id}>{tab === "graded" ? <GradedCard item={item} /> : <HomeworkCard item={item} />}</li>
          ))}
        </ul>
        {classes && byTab(tab).length === 0 && (
          <p className="t-cap muted center mt-24">
            {tab === "todo" ? "Rien à faire pour le moment, bravo !" : tab === "submitted" ? "Aucun devoir en attente de correction." : "Pas encore de correction."}
          </p>
        )}
      </div>
    </main>
  );
}

function HomeworkCard({ item }: { item: ClassItem }) {
  const link = item.status === "todo" ? itemLink(item) : null;
  const art =
    item.kind === "recording" ? (
      <div className="arch a-peach" style={{ width: 56, height: 76, flex: "none", display: "grid", placeItems: "center" }} aria-hidden="true">
        <Icon name="mic" size="lg" style={{ color: "var(--wood-500)" }} />
      </div>
    ) : (
      <ArchArt art="ill-conga" color="sand" height={76} style={{ width: 56, flex: "none" }} />
    );
  const content = (
    <>
      {art}
      <div className="grow">
        <h2 className="t-h2">{item.title}</h2>
        <div className="t-cap muted">{item.subtitle}</div>
        <div className="row gap-4 mt-8 t-cap" style={{ color: item.status === "todo" ? "var(--amber-600)" : "var(--ink-600)" }}>
          <Icon name={item.status === "todo" ? "clock" : "check"} size="sm" />
          {item.status === "todo" ? dueLabel(item.dueAt) : "Rendu, en attente de correction"}
        </div>
      </div>
      {link && <Icon name="chev" />}
    </>
  );
  return link ? (
    <Link to={link} className="card row gap-16" style={{ textDecoration: "none" }}>
      {content}
    </Link>
  ) : (
    <div className="card row gap-16">{content}</div>
  );
}

function GradedCard({ item }: { item: ClassItem }) {
  const stars = item.feedback?.stars ?? 0;
  return (
    <div className="card">
      <div className="row between gap-12">
        <h2 className="t-label">{item.title}</h2>
        <span className="row" style={{ color: "var(--star)" }} role="img" aria-label={`${stars} étoile${stars > 1 ? "s" : ""} sur 3`}>
          {Array.from({ length: 3 }, (_, i) => (
            <Icon key={i} name="star" size="sm" style={{ color: i < stars ? "var(--star)" : "var(--ink-300)" }} />
          ))}
        </span>
      </div>
      <div className="t-cap muted mt-4">
        {item.subtitle}
        {item.grade ? ` · ${item.grade}` : ""}
      </div>
      {item.feedback && (
        <div className="tile a-mint mt-12" style={{ padding: "10px 12px" }}>
          <div className="t-cap" style={{ fontWeight: 500 }}>
            Message du professeur
          </div>
          <div className="t-cap muted mt-4">« {item.feedback.text} »</div>
        </div>
      )}
    </div>
  );
}
