import { useState } from "react";
import { useSearchParams } from "react-router";
import type { Report } from "../../../services/api/contracts/admin";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { InlineSelect } from "../../../ui/components/fields";
import { Icon, type IconName } from "../../../ui/components/Icon";
import { Avatar, Empty, ErrorState, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { since } from "../../../ui/format";
import { Page, refreshShell } from "../../../ui/layout/StaffShell";

const KIND: Record<Report["kind"], { icon: IconName; tone: string; label: string }> = {
  filtered: { icon: "flag", tone: "pink", label: "Filtre auto" },
  nickname: { icon: "users", tone: "sand", label: "Pseudo" },
  recording: { icon: "mic", tone: "grey", label: "Enregistrement" },
};
const ROOM_MODE: Record<Report["roomMode"], string> = { text: "texte court modéré", reactions: "réactions seules", closed: "salon coupé" };
type Action = "close" | "warn-teacher" | "reactions-only" | "close-room";

/** 12.3 Modération des salons d'équipe et des contenus signalés. */
export default function ModerationPage() {
  const query = useQuery("admin.moderation", {});
  const [params, setParams] = useSearchParams();
  const [show, setShow] = useState<"open" | "all">("open");

  if (query.error) return <Page title="Modération"><ErrorState message="Impossible de charger les signalements." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Modération"><PageSkeleton /></Page>;
  const reports = query.data;
  const openCount = reports.filter((r) => r.status === "open").length;
  const list = show === "open" ? reports.filter((r) => r.status === "open") : reports;
  const current = reports.find((r) => r.id === params.get("signalement")) ?? list[0];

  async function resolve(report: Report, action: Action) {
    if (action === "close-room" && !(await confirmAction({ title: "Couper ce salon ?", message: "Les élèves ne pourront plus écrire ni réagir dans ce salon jusqu'à sa réouverture par le professeur.", confirmLabel: "Couper le salon", danger: true }))) return;
    query.setData(await callApi("admin.moderation.resolve", { reportId: report.id, action }));
    refreshShell();
    toast.success({ close: "Signalement classé", "warn-teacher": "Le professeur a été averti", "reactions-only": "Salon limité aux réactions prédéfinies", "close-room": "Salon coupé" }[action]);
  }

  return (
    <Page
      title="Modération"
      actions={
        <InlineSelect
          label="Signalements affichés"
          width={240}
          value={show}
          onChange={setShow}
          options={[
            { value: "open", label: `Signalements ouverts · ${String(openCount)}` },
            { value: "all", label: `Tous les signalements · ${String(reports.length)}` },
          ]}
        />
      }
    >
      <div className="moderation-layout">
        <div className="wcard col gap-8" style={{ padding: 12 }}>
          {list.length === 0 && <Empty icon="check" title="Aucun signalement ouvert" />}
          <ul className="col gap-4" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {list.map((r) => (
              <li key={r.id}>
                <button type="button" className={`report-row ${r.id === current?.id ? "on" : ""}`} aria-current={r.id === current?.id ? true : undefined} onClick={() => setParams({ signalement: r.id }, { replace: true })}>
                  <span className={`arch a-${KIND[r.kind].tone}`} style={{ width: 34, height: 34, display: "grid", placeItems: "center", flex: "none" }}>
                    <Icon name={KIND[r.kind].icon} size={16} />
                  </span>
                  <span className="grow min0">
                    <b className="fw5 t13" style={{ display: "block" }}>
                      {r.title}
                    </b>
                    <span className="t11 muted">
                      {r.context}
                      {r.status === "closed" ? " · classé" : ""}
                    </span>
                  </span>
                  <span className="t11 muted2 nw">{since(r.at)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="t11 muted2" style={{ marginTop: "auto", padding: 8 }}>
            Journaux des salons conservés 30 jours, consultables par le professeur de la classe et par l'administrateur.
          </div>
        </div>
        {current ? <ReportDetail report={current} onResolve={resolve} /> : <div />}
      </div>
    </Page>
  );
}

function ReportDetail({ report, onResolve }: { report: Report; onResolve: (r: Report, a: Action) => Promise<void> }) {
  const closed = report.status === "closed";
  return (
    <div className="col gap-16 min0">
      <div className="wcard">
        <div className="row between gap-12">
          <div className="min0">
            <b className="fw6">{report.room ? `Salon « ${report.room.name} »` : report.title}</b>
            <div className="t11 muted">
              {report.room ? `${report.room.context} · ${ROOM_MODE[report.roomMode]}` : report.context}
            </div>
          </div>
          <Tag tone={closed ? "grey" : report.kind === "filtered" ? "err" : "warn"}>{closed ? "Classé" : KIND[report.kind].label}</Tag>
        </div>
        <div className="col gap-12 mt-16" aria-label="Messages du salon">
          {report.messages.length === 0 && <span className="t13 muted">Aucun message associé à ce signalement.</span>}
          {report.messages.map((m, i) => (
            <div key={i} className="row gap-12">
              <Avatar name={m.author} tone={m.tone} size={30} />
              <div className={`bubble ${m.flag === "masked" ? "masked" : ""}`}>
                <b className="fw5 t12">{m.author}</b>
                <div className="t13">{m.text}</div>
              </div>
              {m.flag === "masked" && <span className="t11 muted2 nw">masqué automatiquement</span>}
              {m.flag === "preset" && <span className="t11 muted2 nw">réaction prédéfinie</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="wcard row gap-12 wrap" style={{ padding: "12px 16px" }}>
        <AsyncButton className="wbtn sec" onClick={() => onResolve(report, "close")} disabled={closed}>
          Classer
        </AsyncButton>
        <AsyncButton className="wbtn sec" onClick={() => onResolve(report, "warn-teacher")} disabled={closed}>
          <Icon name="mail" size={16} />
          Avertir le prof
        </AsyncButton>
        {report.room && (
          <AsyncButton className="wbtn sec" onClick={() => onResolve(report, "reactions-only")} disabled={closed || report.roomMode !== "text"}>
            <Icon name="sliders" size={16} />
            Réactions seules
          </AsyncButton>
        )}
        <span className="grow" />
        {report.room && (
          <AsyncButton className="wbtn danger" onClick={() => onResolve(report, "close-room")} disabled={closed || report.roomMode === "closed"}>
            <Icon name="close" size={16} />
            Couper le salon
          </AsyncButton>
        )}
      </div>
    </div>
  );
}
