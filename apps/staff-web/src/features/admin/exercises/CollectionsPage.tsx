import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { attackBeats, POLYRHYTHM_3_2, type RhythmEvent } from "@musikids/music-core/music/rhythm";
import { findLine, mainVoice } from "@musikids/music-core/music/rhythmTable";
import type { Collection, CollectionEntry } from "../../../services/api/contracts/admin";
import { audio } from "../../../services/audio/audio";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { Icon } from "../../../ui/components/Icon";
import { ErrorState, Kpi, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { since } from "../../../ui/format";
import { Page } from "../../../ui/layout/StaffShell";

type Filter = "all" | "pending" | "todo" | "two";

async function playRhythm(events: readonly RhythmEvent[], tempo = 80, pitch = 900) {
  await audio.unlock();
  const beat = 60_000 / tempo;
  const start = audio.nowMs() + 80;
  attackBeats(events).forEach((b, i) => audio.playClick(start + b * beat, i === 0, pitch));
}

function replay(entry: CollectionEntry) {
  if (entry.lineId) {
    const line = findLine(entry.lineId);
    if (line) void playRhythm(mainVoice(line));
    return;
  }
  if (entry.hands === "two") {
    void playRhythm(POLYRHYTHM_3_2.right, 72, 1200);
    void playRhythm(POLYRHYTHM_3_2.left, 72, 600);
  }
}

const canReplay = (entry: CollectionEntry) => Boolean(entry.lineId && findLine(entry.lineId)) || (entry.hands === "two" && entry.verification !== "todo");

/** 11.4 Recueils de l'école : saisie, double vérification par un second administrateur, publication. */
export default function CollectionsPage() {
  const query = useQuery("admin.collections", {});
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");

  if (query.error) return <Page title="Recueils"><ErrorState message="Impossible de charger les recueils." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Recueils"><PageSkeleton /></Page>;
  const collections = query.data;
  const current = collections.find((c) => c.id === params.get("recueil")) ?? collections[0];
  if (!current) return <Page title="Recueils"><Note>Aucun recueil.</Note></Page>;
  const collectionId = current.id;
  const isCanons = collectionId === "col-canons";

  const rows = current.entries.filter((e) => (filter === "pending" ? e.verification === "pending" : filter === "todo" ? e.verification === "todo" : filter === "two" ? e.hands === "two" : true));
  const counts = { pending: current.entries.filter((e) => e.verification === "pending").length, todo: current.entries.filter((e) => e.verification === "todo").length };

  async function act(entry: CollectionEntry, action: "verify" | "publish") {
    query.setData(await callApi("admin.collection.verify", { collectionId, entryId: entry.id, action }));
    toast.success(action === "verify" ? `${entry.reference} vérifiée` : `${entry.reference} publiée dans le catalogue`);
  }

  return (
    <Page title="Recueils">
      <div className="wtabs" role="tablist" aria-label="Recueils">
        {collections.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === current.id}
            onClick={() => {
              setFilter("all");
              setParams({ recueil: c.id }, { replace: true });
            }}
          >
            {c.name} · {c.total}
          </button>
        ))}
      </div>
      <CollectionKpis collection={current} />
      <div className="chips" role="group" aria-label="Filtrer les entrées">
        <Icon name="filter" size={16} style={{ color: "var(--ink-600)" }} />
        {(
          [
            ["all", "Toutes"],
            ["pending", `À vérifier · ${String(counts.pending)}`],
            ["todo", `À saisir · ${String(counts.todo)}`],
            ...(isCanons ? [] : ([["two", "Deux mains"]] as const)),
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className="tag grey" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="wcard flush">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Référence source</th>
                <th className="hide-tablet">Unité</th>
                <th>Mesure</th>
                {!isCanons && <th>Mains</th>}
                <th className="hide-tablet">Saisi par</th>
                <th>Vérification</th>
                <th>Publication</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className="fw5">{e.reference}</td>
                  <td className="hide-tablet">{e.unit}</td>
                  <td>{e.meter}</td>
                  {!isCanons && <td>{e.hands === "two" ? <Tag tone="lilac">Deux mains</Tag> : <Tag tone="grey">Une main</Tag>}</td>}
                  <td className="t12 hide-tablet">{e.enteredBy ? `${e.enteredBy} · ${e.enteredAt ? since(e.enteredAt) : ""}` : "—"}</td>
                  <td>
                    {e.verification === "verified" ? (
                      <Tag tone="ok" icon="check">
                        Vérifiée par {e.verifiedBy}
                      </Tag>
                    ) : e.verification === "pending" ? (
                      <Tag tone="warn">À vérifier</Tag>
                    ) : (
                      <Tag tone="grey">À saisir</Tag>
                    )}
                  </td>
                  <td>{e.published ? <Tag tone="ok">Publié</Tag> : <Tag tone="grey">—</Tag>}</td>
                  <td>
                    <div className="row gap-4 end">
                      {isCanons && e.verification !== "todo" ? (
                        <Link to={`/admin/canons/${e.id}`} className="wbtn ghost sm">
                          <Icon name="edit" size={16} />
                          Ouvrir
                        </Link>
                      ) : canReplay(e) ? (
                        <button type="button" className="wbtn ghost sm" onClick={() => replay(e)}>
                          <Icon name="play" size={16} />
                          Réécouter
                        </button>
                      ) : null}
                      {e.verification === "pending" && !isCanons && (
                        <AsyncButton className="wbtn soft sm" onClick={() => act(e, "verify")}>
                          <Icon name="shield" size={16} />
                          Valider
                        </AsyncButton>
                      )}
                      {e.verification === "verified" && !e.published && (
                        <AsyncButton className="wbtn soft sm" onClick={() => act(e, "publish")}>
                          Publier
                        </AsyncButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted center" style={{ padding: 24 }}>
                    Aucune entrée pour ce filtre.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Note tone="sand" icon="shield">
        <b>Double vérification</b> : chaque entrée est validée par un autre administrateur que son auteur. La référence source reste visible par les professeurs.
      </Note>
    </Page>
  );
}

function CollectionKpis({ collection: c }: { collection: Collection }) {
  return (
    <div className="kpis">
      <Kpi icon="edit" value={`${String(c.entered)} / ${String(c.total)}`} label="lignes saisies" detail="éditeur rythmique" bordered />
      <Kpi icon="shield" value={c.verified} label="vérifiées (2ᵉ admin)" bordered />
      <Kpi icon="eye" value={c.pending} label="en attente de vérification" bordered />
      <Kpi icon="check" value={c.published} label="publiées dans le catalogue" bordered />
    </div>
  );
}
