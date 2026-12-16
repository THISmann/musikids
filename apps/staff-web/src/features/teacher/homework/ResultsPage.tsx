import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { generateNamingQuestion, NAMING_LEVELS, namingLevel, type NamingLevel } from "@musikids/music-core/exercises/noteNaming";
import { degreeName, type Degree } from "@musikids/music-core/music/notes";
import { createRng } from "@musikids/music-core/music/random";
import { Staff } from "@musikids/music-core/react/Staff";
import type { Cell, Results } from "../../../services/api/contracts/homework";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Avatar, ErrorState, Kpi, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { downloadText, toCsv } from "../../../ui/format";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";

const CELL_LABEL: Record<NonNullable<Cell>, string> = { ok: "juste", partial: "partiel", wrong: "faux" };
const NOTES_PER_STAFF = 4;

/** Points automatiques (sur 4) correspondant à une case. */
function autoPoints(cell: Cell): number {
  return cell === "ok" ? 4 : cell === "partial" ? 2 : 0;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function level(id: string): NamingLevel {
  try {
    return namingLevel(id);
  } catch {
    return NAMING_LEVELS[0] as NamingLevel;
  }
}

/** 9.3 Résultats d'un devoir : carte de chaleur, détail d'une portée, note surchargée. */
export default function ResultsPage() {
  const { homeworkId = "" } = useParams();
  const navigate = useNavigate();
  const results = useQuery("teacher.homework.results", { homeworkId });
  const [sel, setSel] = useState<{ studentId: string; question: number } | null>(null);

  if (results.error) return <Page title="Résultats du devoir"><ErrorState message="Pas encore de résultats pour ce devoir." onRetry={() => void results.reload()} /></Page>;
  if (!results.data) return <Page title="Résultats du devoir"><PageSkeleton /></Page>;
  const r = results.data;
  const columns = Math.max(0, ...r.rows.map((row) => row.cells.length));
  const submitted = r.rows.filter((row) => row.cells.some((c) => c !== null)).length;
  const selected = sel ?? firstCell(r);
  const selRow = selected ? r.rows.find((row) => row.studentId === selected.studentId) : undefined;

  function exportCsv() {
    const header = ["Élève", ...Array.from({ length: columns }, (_, i) => `Portée ${String(i + 1)}`), "Score (%)"];
    const lines = r.rows.map((row) => [row.firstName, ...Array.from({ length: columns }, (_, i) => { const c = row.cells[i]; return c ? CELL_LABEL[c] : ""; }), Math.round(row.score)]);
    downloadText(`resultats-${r.homework.id}.csv`, toCsv([header, ...lines]));
  }

  async function redo() {
    const { homeworkId: id } = await callApi("teacher.homework.redo", { homeworkId });
    toast.success("Devoir « À refaire » créé pour les élèves sous 70 %");
    void navigate(`/prof/devoirs?classe=${r.homework.classId}#${id}`);
  }

  return (
    <Page
      title="Résultats du devoir"
      crumb={<Crumbs items={[{ label: "Devoirs", to: "/prof/devoirs" }, { label: r.homework.title }]} />}
      actions={
        <>
          <button type="button" className="wbtn sec" onClick={exportCsv}>
            <Icon name="download" size={16} />
            Exporter CSV
          </button>
          <AsyncButton className="wbtn soft" onClick={redo}>
            <Icon name="replay" size={16} />
            Donner les erreurs à refaire
          </AsyncButton>
        </>
      }
    >
      <div className="kpis" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <Kpi icon="users" value={`${String(submitted)}/${String(r.rows.length)}`} label="élèves ont rendu" bordered />
        <Kpi icon="star" value={`${String(r.kpis.average)} %`} label="score moyen" bordered />
        <Kpi icon="alert" value={r.kpis.worstNote} label="note la plus ratée" bordered />
        <Kpi icon="clock" value={`${String(r.kpis.avgMinutes)} min`} label="temps moyen" bordered />
      </div>
      <div className="split" style={{ gridTemplateColumns: "1fr 420px", alignItems: "start" }}>
        <div className="wcard min0">
          <div className="card-head">
            <h3>Réussite par portée</h3>
            <span className="row gap-8 t11 muted" aria-hidden="true">
              <i className="legend ok" />
              juste
              <i className="legend partial" />
              partiel
              <i className="legend wrong" />
              faux
            </span>
          </div>
          <div className="tbl-wrap">
            <table className="tbl heat-tbl">
              <thead>
                <tr>
                  <th>Élève</th>
                  {Array.from({ length: columns }, (_, i) => (
                    <th key={i} className="center">
                      {i + 1}
                    </th>
                  ))}
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row) => (
                  <tr key={row.studentId} aria-current={selected?.studentId === row.studentId ? "true" : undefined}>
                    <td>
                      <div className="who">
                        <Avatar name={row.firstName} tone={row.tone} size={28} />
                        <b>{row.firstName}</b>
                      </div>
                    </td>
                    {Array.from({ length: columns }, (_, i) => {
                      const cell = row.cells[i] ?? null;
                      const isSel = selected?.studentId === row.studentId && selected.question === i;
                      const overridden = row.overrides[String(i)];
                      return (
                        <td key={i} className="heat">
                          {cell ? (
                            <button
                              type="button"
                              className={`cell ${cell} ${isSel ? "sel" : ""}`}
                              onClick={() => setSel({ studentId: row.studentId, question: i })}
                              aria-label={`${row.firstName}, portée ${String(i + 1)} : ${CELL_LABEL[cell]}${overridden ? ", note modifiée" : ""}`}
                              aria-pressed={isSel}
                            >
                              {overridden ? "✎" : ""}
                            </button>
                          ) : (
                            <span className="cell none" aria-label="non rendu" />
                          )}
                        </td>
                      );
                    })}
                    <td className="fw5">{Math.round(row.score)} %</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-16">
            <Note tone="sand" icon="info">
              {r.insight}
            </Note>
          </div>
        </div>
        {selected && selRow && (
          <CellDetail
            key={`${selected.studentId}-${String(selected.question)}`}
            results={r}
            row={selRow}
            question={selected.question}
            onSaved={() => void results.reload()}
            onCancel={() => setSel(null)}
          />
        )}
      </div>
    </Page>
  );
}

function firstCell(r: Results): { studentId: string; question: number } | null {
  for (const row of r.rows) {
    const q = row.cells.findIndex((c) => c === "wrong");
    if (q >= 0) return { studentId: row.studentId, question: q };
  }
  const row = r.rows.find((x) => x.cells.some((c) => c));
  return row ? { studentId: row.studentId, question: row.cells.findIndex((c) => c) } : null;
}

function CellDetail({ results, row, question, onSaved, onCancel }: { results: Results; row: Results["rows"][number]; question: number; onSaved: () => void; onCancel: () => void }) {
  const cell = row.cells[question] ?? null;
  const override = row.overrides[String(question)];
  const auto = autoPoints(cell);
  const [score, setScore] = useState(String(override?.score ?? auto));
  const [reason, setReason] = useState(override?.reason ?? "");
  const lvl = level(results.levelId);

  const sheet = useMemo(() => {
    const notes = generateNamingQuestion(createRng(hash(`${row.studentId}:${String(question)}`)), lvl, NOTES_PER_STAFF);
    const wrongCount = NOTES_PER_STAFF - auto;
    const wrongAt = new Set(Array.from({ length: wrongCount }, (_, k) => (1 + k * 2) % NOTES_PER_STAFF));
    return notes.map((n, i) => ({ note: n, wrong: wrongAt.has(i), answer: wrongAt.has(i) ? (((n.degree + 1) % 7) as Degree) : n.degree }));
  }, [row.studentId, question, lvl, auto]);

  const scoreNum = Number(score);
  const valid = Number.isInteger(scoreNum) && scoreNum >= 0 && scoreNum <= NOTES_PER_STAFF && reason.trim().length >= 3;

  async function save() {
    await callApi("teacher.homework.override", { homeworkId: results.homework.id, studentId: row.studentId, question, score: scoreNum, reason: reason.trim() });
    toast.success("Note modifiée : l'élève voit le motif dans son devoir");
    onSaved();
  }

  return (
    <div className="wcard col gap-12">
      <div className="row between">
        <b className="fw6">
          {row.firstName} · portée {question + 1}
        </b>
        <Tag tone={cell === "ok" ? "ok" : cell === "partial" ? "warn" : "err"}>
          Correction auto : {auto}/{NOTES_PER_STAFF}
        </Tag>
      </div>
      <div className="t12 muted">
        {lvl.label} · clé de {lvl.clef === "bass" ? "fa" : "sol"} · 1ᵉʳ essai
      </div>
      <div className="staff-box">
        <Staff clef={lvl.clef} label={`Portée ${String(question + 1)} de ${row.firstName}`} notes={sheet.map((s) => ({ note: s.note, color: s.wrong ? "var(--error)" : "var(--success)" }))} />
        <div className="row" style={{ justifyContent: "space-around", paddingLeft: 30 }}>
          {sheet.map((s, i) => (
            <div key={i} className="col" style={{ alignItems: "center", gap: 2 }}>
              <span className={`name-box ${s.wrong ? "bad" : "good"}`}>{s.wrong ? <s>{degreeName(s.answer, "latin")}</s> : degreeName(s.answer, "latin")}</span>
              {s.wrong && (
                <span className="t11 fw6" style={{ color: "var(--success)" }}>
                  → {degreeName(s.note.degree, "latin")}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      {override && (
        <Note tone="mint" icon="edit">
          Note modifiée : {override.score}/{NOTES_PER_STAFF} · « {override.reason} »
        </Note>
      )}
      <div className="sep" />
      <div className="col gap-8">
        <b className="fw5 t13">Surcharger la note</b>
        <span className="t12 muted">La correction automatique compte le nom sans l'octave. Vous pouvez la modifier en expliquant pourquoi.</span>
        <div className="row gap-8 top">
          <TextField label="Note /4" type="number" min={0} max={NOTES_PER_STAFF} value={score} onChange={setScore} style={{ width: 60 }} />
          <TextField className="grow" label="Motif, visible par l'élève" value={reason} onChange={setReason} maxLength={200} placeholder="Ex. Note juste mais mal placée sur la ligne" />
        </div>
      </div>
      <div className="row gap-8">
        <button type="button" className="wbtn sec" style={{ flex: 1 }} onClick={onCancel}>
          Fermer
        </button>
        <AsyncButton className="wbtn pri" onClick={save} disabled={!valid}>
          Enregistrer
        </AsyncButton>
      </div>
    </div>
  );
}
