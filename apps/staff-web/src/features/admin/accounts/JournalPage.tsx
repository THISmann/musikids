import { useMemo, useState } from "react";
import { useQuery } from "../../../services/useApi";
import { InlineSelect, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { ErrorState, Note, Skeleton } from "../../../ui/components/primitives";
import { downloadText, toCsv } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";
import { JournalTable } from "./JournalTable";

/** Journal complet des modifications (auteur, date, action, cible), filtrable et exportable. */
export default function JournalPage() {
  const [limit, setLimit] = useState<"50" | "200" | "500">("50");
  const journal = useQuery("admin.journal", { limit: Number(limit) });
  const [search, setSearch] = useState("");
  const [author, setAuthor] = useState("all");
  const authors = useMemo(() => [...new Set((journal.data ?? []).map((e) => e.author))], [journal.data]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (journal.data ?? []).filter((e) => (author === "all" || e.author === author) && (!q || `${e.action} ${e.target}`.toLowerCase().includes(q)));
  }, [journal.data, search, author]);

  return (
    <Page
      title="Journal"
      actions={
        <button
          type="button"
          className="wbtn sec"
          disabled={rows.length === 0}
          onClick={() => downloadText("musikids-journal.csv", toCsv([["Date", "Auteur", "Action", "Cible"], ...rows.map((e) => [new Date(e.at).toISOString(), e.author, e.action, e.target])]))}
        >
          <Icon name="download" size={16} />
          Exporter
        </button>
      }
    >
      <div className="row gap-12 wrap">
        <TextField label={<span className="sr-only">Chercher dans le journal</span>} value={search} onChange={setSearch} icon="search" pill placeholder="Action ou contenu" maxLength={60} className="w-320" />
        <InlineSelect label="Auteur" width={200} value={author} onChange={setAuthor} options={[{ value: "all", label: "Tous les auteurs" }, ...authors.map((a) => ({ value: a, label: a }))]} />
        <InlineSelect
          label="Nombre d'entrées"
          width={160}
          value={limit}
          onChange={setLimit}
          options={[
            { value: "50", label: "50 dernières" },
            { value: "200", label: "200 dernières" },
            { value: "500", label: "500 dernières" },
          ]}
        />
      </div>
      {journal.error ? <ErrorState message="Impossible de charger le journal." onRetry={() => void journal.reload()} /> : null}
      <div className="wcard flush">{journal.data ? <JournalTable entries={rows} /> : <Skeleton height={320} />}</div>
      <Note tone="mint" icon="shield">
        Le journal est en lecture seule : chaque publication, vérification, suspension ou modification de contenu y est inscrite automatiquement avec son auteur.
      </Note>
    </Page>
  );
}
