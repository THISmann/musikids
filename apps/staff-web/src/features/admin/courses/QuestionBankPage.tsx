import { useState } from "react";
import { useParams } from "react-router";
import { QuestionSaveSchema, type Question, type QuestionBank, type QuestionType } from "../../../services/api/contracts/admin";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, confirmAction, toast } from "../../../ui/components/feedback";
import { SelectField, TextArea, TextField } from "../../../ui/components/fields";
import { Icon, Illustration } from "../../../ui/components/Icon";
import { Drawer } from "../../../ui/components/Modal";
import { Bar, ErrorState, Note, PageSkeleton, Tag } from "../../../ui/components/primitives";
import { Crumbs, Page } from "../../../ui/layout/StaffShell";
import { STATUS_TAG } from "../contentUi";
import { QUESTION_TYPES } from "./courseUi";

type Figure = Question["choices"][number]["figure"];
type Draft = Omit<Question, "successRate" | "status" | "insight" | "id"> & { id: string | null };

const FIGURES: { value: NonNullable<Figure>; label: string }[] = [
  { value: "n-q", label: "Noire" },
  { value: "n-h", label: "Blanche" },
  { value: "n-w", label: "Ronde" },
  { value: "n-8", label: "Croches" },
];
const BASE_TOPICS = ["Durées", "Rythme", "Notes", "Écoute", "Intervalles", "Nuances"];

function choicesFor(type: QuestionType, previous: Draft["choices"]): Draft["choices"] {
  if (type === "truefalse") return [{ label: "Vrai", figure: null }, { label: "Faux", figure: null }];
  if (type === "clapback") return [];
  const base = previous.length >= 2 ? previous : [{ label: "", figure: null }, { label: "", figure: null }, { label: "", figure: null }];
  return type === "mcq-image" ? base.map((c, i) => ({ ...c, figure: c.figure ?? FIGURES[i % FIGURES.length]?.value ?? null })) : base.map((c) => ({ ...c, figure: null }));
}

const blank = (): Draft => ({ id: null, type: "mcq-text", prompt: "", choices: choicesFor("mcq-text", []), correct: 0, explanation: "", topic: "Durées", difficulty: 2 });

/** 10.4 Quiz d'étape : banque de questions (au moins 20), tirage par essai, statistiques de réussite. */
export default function QuestionBankPage() {
  const { bankId = "" } = useParams();
  const query = useQuery("admin.questionBank", { bankId });
  const [editing, setEditing] = useState<{ draft: Draft; source: Question | null } | null>(null);

  if (query.error) return <Page title="Banque de questions"><ErrorState message="Banque introuvable." onRetry={() => void query.reload()} /></Page>;
  if (!query.data) return <Page title="Banque de questions"><PageSkeleton /></Page>;
  const bank = query.data;
  const enough = bank.questions.length >= bank.minimum;
  const topics = [...new Set([...BASE_TOPICS, ...bank.questions.map((q) => q.topic)])];

  return (
    <Page
      title="Quiz d'étape · banque de questions"
      crumb={<Crumbs items={[{ label: "Cours", to: "/admin/cours" }, { label: bank.roadmapName }, { label: `Étape ${String(bank.step)} · ${bank.stepTitle}` }]} />}
      actions={
        <button type="button" className="wbtn pri" onClick={() => setEditing({ draft: blank(), source: null })}>
          <Icon name="plus" size={16} />
          Nouvelle question
        </button>
      }
    >
      <div className="row gap-8 wrap">
        <Tag tone={enough ? "ok" : "err"} icon={enough ? "check" : "alert"}>
          {bank.questions.length} questions · minimum {bank.minimum}
        </Tag>
        <Tag tone="info">{bank.quizLength} tirées à chaque essai</Tag>
        <Tag tone="info">
          Seuil : {bank.passScore}/{bank.quizLength}
        </Tag>
        <Tag tone="grey">Mélange des types</Tag>
      </div>
      {!enough && (
        <Note tone="pink" icon="alert">
          Il manque {bank.minimum - bank.questions.length} question(s) : l'étape restera masquée aux élèves tant que la banque est incomplète.
        </Note>
      )}
      <div className="wcard flush">
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th>Question</th>
                <th>Type</th>
                <th className="hide-tablet">Notion</th>
                <th>Réussite</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {bank.questions.map((q, i) => (
                <tr key={q.id} aria-current={editing?.source?.id === q.id ? true : undefined}>
                  <td className="muted">{i + 1}</td>
                  <td>
                    <button type="button" className="link-btn fw5" onClick={() => setEditing({ draft: { ...q }, source: q })}>
                      {q.prompt}
                    </button>
                  </td>
                  <td>
                    <Tag tone="grey">{QUESTION_TYPES[q.type]}</Tag>
                  </td>
                  <td className="t12 muted hide-tablet">{q.topic}</td>
                  <td>
                    {q.successRate === null ? (
                      <span className="t12 muted2">Pas encore jouée</span>
                    ) : (
                      <span className="row gap-8">
                        <Bar value={q.successRate} width={60} tone={q.successRate < 70 ? "warn" : undefined} label={`Réussite ${String(q.successRate)} %`} />
                        <span className="t12 muted">{q.successRate} %</span>
                      </span>
                    )}
                  </td>
                  <td>
                    <Tag tone={STATUS_TAG[q.status].tone}>{q.status === "published" ? "Publiée" : STATUS_TAG[q.status].label}</Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && (
        <QuestionDrawer
          key={editing.source?.id ?? "new"}
          bank={bank}
          initial={editing.draft}
          source={editing.source}
          number={editing.source ? bank.questions.indexOf(editing.source) + 1 : bank.questions.length + 1}
          topics={topics}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            query.setData(next);
            setEditing(null);
          }}
        />
      )}
    </Page>
  );
}

interface DrawerProps {
  bank: QuestionBank;
  initial: Draft;
  source: Question | null;
  number: number;
  topics: string[];
  onClose: () => void;
  onSaved: (bank: QuestionBank) => void;
}

function QuestionDrawer({ bank, initial, source, number, topics, onClose, onSaved }: DrawerProps) {
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const hasChoices = draft.type !== "clapback";
  const fixedChoices = draft.type === "truefalse";
  const ordered = draft.type === "order";

  const setChoice = (i: number, patch: Partial<Draft["choices"][number]>) => set("choices", draft.choices.map((c, k) => (k === i ? { ...c, ...patch } : c)));

  async function save() {
    const question = { id: draft.id, type: draft.type, prompt: draft.prompt, choices: draft.choices, correct: ordered || !hasChoices ? 0 : draft.correct, explanation: draft.explanation, topic: draft.topic.trim(), difficulty: draft.difficulty };
    const parsed = QuestionSaveSchema.safeParse({ bankId: bank.id, question });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Question incomplète");
      return;
    }
    if (hasChoices && draft.choices.some((c) => !c.label.trim() && !c.figure)) {
      setError("Chaque réponse a besoin d'un libellé ou d'une figure.");
      return;
    }
    onSaved(await callApi("admin.question.save", parsed.data));
    toast.success(draft.id ? "Question enregistrée" : "Question ajoutée en brouillon");
  }

  async function remove() {
    if (!source) return;
    if (!(await confirmAction({ title: "Supprimer cette question ?", message: `« ${source.prompt} » sera retirée de la banque.`, confirmLabel: "Supprimer", danger: true }))) return;
    onSaved(await callApi("admin.question.delete", { bankId: bank.id, questionId: source.id }));
    toast.success("Question supprimée");
  }

  return (
    <Drawer
      title={`Question ${String(number)}`}
      onClose={onClose}
      width={460}
      footer={
        <>
          {source && (
            <AsyncButton className="wbtn danger" onClick={remove} disabled={bank.questions.length <= bank.minimum} title={bank.questions.length <= bank.minimum ? `La banque doit garder au moins ${String(bank.minimum)} questions` : undefined}>
              <Icon name="trash" size={16} />
              Supprimer
            </AsyncButton>
          )}
          <span className="grow" />
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" onClick={save}>
            Enregistrer
          </AsyncButton>
        </>
      }
    >
      <div className="col gap-16">
        <SelectField
          label="Type"
          value={draft.type}
          onChange={(type) => setDraft((d) => ({ ...d, type, choices: choicesFor(type, d.choices), correct: 0 }))}
          options={(Object.keys(QUESTION_TYPES) as QuestionType[]).map((t) => ({ value: t, label: QUESTION_TYPES[t] }))}
        />
        <TextField label="Énoncé" value={draft.prompt} onChange={(v) => set("prompt", v)} maxLength={140} data-autofocus />
        {hasChoices ? (
          <fieldset className="field">
            <legend className="t12 fw5" style={{ color: "var(--ink-600)", marginBottom: 6 }}>
              {ordered ? "Éléments dans le bon ordre" : "Réponses (cliquer pour marquer la bonne)"}
            </legend>
            <div className={draft.type === "mcq-image" ? "choice-grid" : "col gap-8"}>
              {draft.choices.map((c, i) => (
                <div key={i} className={`opt choice-edit ${!ordered && draft.correct === i ? "on" : ""}`}>
                  {!ordered && (
                    <input type="radio" name="correct" className="radio" checked={draft.correct === i} onChange={() => set("correct", i)} aria-label={`Réponse ${String(i + 1)} correcte`} />
                  )}
                  {ordered && <span className="step-num">{i + 1}</span>}
                  {draft.type === "mcq-image" && c.figure && <Illustration name={c.figure} width={c.figure === "n-8" ? 34 : 20} height={40} style={{ color: "var(--ink-900)" }} />}
                  {draft.type === "mcq-image" && (
                    <select className="mini-select" value={c.figure ?? ""} aria-label={`Figure de la réponse ${String(i + 1)}`} onChange={(e) => setChoice(i, { figure: (e.target.value || null) as Figure })}>
                      {FIGURES.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <input className="inline-input grow" value={c.label} maxLength={40} disabled={fixedChoices} placeholder="Libellé" aria-label={`Libellé de la réponse ${String(i + 1)}`} onChange={(e) => setChoice(i, { label: e.target.value })} />
                  {!ordered && draft.correct === i && (
                    <Tag tone="ok" icon="check">
                      Bonne
                    </Tag>
                  )}
                  {!fixedChoices && draft.choices.length > 2 && (
                    <button
                      type="button"
                      className="ibtn"
                      aria-label={`Retirer la réponse ${String(i + 1)}`}
                      onClick={() => setDraft((d) => ({ ...d, choices: d.choices.filter((_, k) => k !== i), correct: d.correct === i ? 0 : d.correct > i ? d.correct - 1 : d.correct }))}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!fixedChoices && draft.choices.length < 6 && (
              <button type="button" className="wbtn soft sm mt-8" onClick={() => set("choices", [...draft.choices, { label: "", figure: draft.type === "mcq-image" ? "n-q" : null }])}>
                <Icon name="plus" size={14} />
                Ajouter une réponse
              </button>
            )}
          </fieldset>
        ) : (
          <Note tone="mint" icon="music">
            Clapback : l'élève frappe le rythme décrit dans l'énoncé ; la réponse est notée automatiquement.
          </Note>
        )}
        <TextArea label="Explication après une erreur" value={draft.explanation} onChange={(v) => set("explanation", v)} maxLength={300} rows={2} />
        <div className="grid2" style={{ gap: 12 }}>
          <TextField label="Notion" value={draft.topic} onChange={(v) => set("topic", v)} maxLength={40} list="bank-topics" />
          <datalist id="bank-topics">
            {topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <SelectField label="Difficulté" value={String(draft.difficulty)} onChange={(v) => set("difficulty", Number(v))} options={[1, 2, 3].map((n) => ({ value: String(n), label: `${String(n)} sur 3` }))} />
        </div>
        {source?.insight && (
          <Note tone="sand" icon="chart">
            {source.successRate !== null ? `Réussie par ${String(source.successRate)} % des élèves. ` : ""}
            {source.insight}
          </Note>
        )}
        {error && (
          <div className="note pink" role="alert">
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}
      </div>
    </Drawer>
  );
}
