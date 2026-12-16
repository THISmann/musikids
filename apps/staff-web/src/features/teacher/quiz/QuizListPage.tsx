import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { callApi, useQuery } from "../../../services/useApi";
import { AsyncButton, toast } from "../../../ui/components/feedback";
import { InlineSelect, SelectField, TextField } from "../../../ui/components/fields";
import { Icon } from "../../../ui/components/Icon";
import { Modal } from "../../../ui/components/Modal";
import { Empty, ErrorState, Note, Skeleton } from "../../../ui/components/primitives";
import { Page } from "../../../ui/layout/StaffShell";
import { QuizTable } from "./QuizTable";

/** Quiz en direct : liste, création. */
export default function QuizListPage() {
  const [params, setParams] = useSearchParams();
  const classId = params.get("classe") ?? "";
  const classes = useQuery("teacher.classes", {});
  const quizzes = useQuery("teacher.quizzes", {});
  const [creating, setCreating] = useState(params.get("nouveau") === "1");
  const shown = (quizzes.data ?? []).filter((q) => !classId || q.classId === classId);
  const upcoming = shown.filter((q) => q.status !== "done");
  const past = shown.filter((q) => q.status === "done");

  return (
    <Page
      title="Quiz"
      actions={
        <>
          <InlineSelect
            label="Classe"
            width={200}
            value={classId}
            onChange={(v) => setParams(v ? { classe: v } : {}, { replace: true })}
            options={[{ value: "", label: "Toutes les classes" }, ...(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))]}
          />
          <button type="button" className="wbtn pri" onClick={() => setCreating(true)}>
            <Icon name="plus" size={16} />
            Nouveau quiz
          </button>
        </>
      }
    >
      {quizzes.error ? <ErrorState message="Impossible de charger les quiz." onRetry={() => void quizzes.reload()} /> : null}
      <h2 className="t14 fw6">À venir</h2>
      <div className="wcard flush">
        {!quizzes.data ? <Skeleton height={180} /> : upcoming.length ? <QuizTable quizzes={upcoming} showClass={!classId} /> : <Empty icon="bolt" title="Aucun quiz à venir" />}
      </div>
      {past.length > 0 && (
        <>
          <h2 className="t14 fw6">Terminés</h2>
          <div className="wcard flush">
            <QuizTable quizzes={past} showClass={!classId} />
          </div>
        </>
      )}
      <Note tone="mint" icon="info">
        Les questions sont tirées des exercices du catalogue : rien à rédiger. Pendant le quiz, le timer est synchronisé par le serveur pour que tous les
        élèves aient exactement le même temps.
      </Note>
      {creating && <CreateQuizModal defaultClassId={classId || classes.data?.[0]?.id || ""} classes={classes.data ?? []} onClose={() => setCreating(false)} />}
    </Page>
  );
}

function CreateQuizModal({ defaultClassId, classes, onClose }: { defaultClassId: string; classes: { id: string; name: string }[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [classId, setClassId] = useState(defaultClassId);
  const [title, setTitle] = useState("Quiz du jeudi");
  const valid = title.trim().length >= 2 && classId !== "";

  async function create() {
    const quiz = await callApi("teacher.quiz.create", { classId, title: title.trim() });
    toast.success("Quiz créé");
    void navigate(`/prof/quiz/${quiz.id}`);
  }

  return (
    <Modal
      title="Nouveau quiz"
      onClose={onClose}
      width={460}
      footer={
        <>
          <button type="button" className="wbtn sec" onClick={onClose}>
            Annuler
          </button>
          <AsyncButton className="wbtn pri" onClick={create} disabled={!valid}>
            Créer et composer
          </AsyncButton>
        </>
      }
    >
      <div className="col gap-12">
        <TextField label="Titre" value={title} onChange={setTitle} maxLength={80} data-autofocus required />
        <SelectField label="Classe" value={classId} onChange={setClassId} options={classes.map((c) => ({ value: c.id, label: c.name }))} />
      </div>
    </Modal>
  );
}
