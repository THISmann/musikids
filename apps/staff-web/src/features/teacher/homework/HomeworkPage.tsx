import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { HomeworkStatus } from "../../../services/api/contracts/homework";
import { useQuery } from "../../../services/useApi";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { ErrorState, Note, Skeleton } from "../../../ui/components/primitives";
import { Page } from "../../../ui/layout/StaffShell";
import { HomeworkTable } from "./HomeworkTable";

const TABS: { id: HomeworkStatus; label: string }[] = [
  { id: "active", label: "En cours" },
  { id: "scheduled", label: "Programmés" },
  { id: "done", label: "Terminés" },
  { id: "draft", label: "Brouillons" },
];

/** 9.1 Devoirs : en cours, programmés, terminés, brouillons. */
export default function HomeworkPage() {
  const [params, setParams] = useSearchParams();
  const classId = params.get("classe") ?? "";
  const [tab, setTab] = useState<HomeworkStatus>("active");
  const classes = useQuery("teacher.classes", {});
  const list = useQuery("teacher.homework.list", classId ? { classId } : {});

  return (
    <Page
      title="Devoirs"
      actions={
        <>
          <InlineSelect
            label="Classe"
            width={200}
            value={classId}
            onChange={(v) => setParams(v ? { classe: v } : {}, { replace: true })}
            options={[{ value: "", label: "Toutes les classes" }, ...(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))]}
          />
          <Link to={classId ? `/prof/catalogue?classe=${classId}` : "/prof/catalogue"} className="wbtn pri">
            <Icon name="plus" size={16} />
            Nouveau devoir
          </Link>
        </>
      }
    >
      <div className="wtabs" role="tablist" aria-label="État des devoirs">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
            {list.data ? ` · ${String(list.data.counts[t.id])}` : ""}
          </button>
        ))}
      </div>
      {list.error ? <ErrorState message="Impossible de charger les devoirs." onRetry={() => void list.reload()} /> : null}
      <div className="wcard flush" role="tabpanel">
        {list.data ? <HomeworkTable items={list.data.items.filter((h) => h.status === tab)} showClass={!classId} /> : <Skeleton height={260} />}
      </div>
      <Note tone="mint" icon="info">
        Le contenu vient toujours du catalogue : exercices, catégories, cours de la feuille de route, ou un enregistrement / une photo à rendre. Les retards
        sont acceptés ou non selon le réglage du devoir.
      </Note>
    </Page>
  );
}
