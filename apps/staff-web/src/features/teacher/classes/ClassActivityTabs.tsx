import { Link } from "react-router";
import type { EndpointOutput } from "../../../services/api";
import { useQuery, type Query } from "../../../services/useApi";
import { Icon } from "../../../ui/components/Icon";
import { Empty, ErrorState, Skeleton } from "../../../ui/components/primitives";
import { HomeworkTable } from "../homework/HomeworkTable";
import { QuizTable } from "../quiz/QuizTable";

export function ClassHomeworkTab({ classId, query }: { classId: string; query: Query<EndpointOutput<"teacher.homework.list">> }) {
  return (
    <>
      <div className="row between">
        <span className="t13 muted">Devoirs donnés à la classe ou à l'un de ses groupes.</span>
        <Link to={`/prof/catalogue?classe=${classId}`} className="wbtn soft sm">
          <Icon name="plus" size={16} />
          Donner un exercice
        </Link>
      </div>
      {query.error ? <ErrorState message="Impossible de charger les devoirs." onRetry={() => void query.reload()} /> : null}
      <div className="wcard flush">{query.data ? <HomeworkTable items={query.data.items} showClass={false} /> : <Skeleton height={220} />}</div>
    </>
  );
}

export function ClassQuizTab({ classId }: { classId: string }) {
  const { data, error, reload } = useQuery("teacher.quizzes", {});
  const quizzes = data?.filter((q) => q.classId === classId);
  return (
    <>
      <div className="row between">
        <span className="t13 muted">Quiz en direct de la classe.</span>
        <Link to={`/prof/quiz?classe=${classId}`} className="wbtn soft sm">
          <Icon name="plus" size={16} />
          Composer un quiz
        </Link>
      </div>
      {error ? <ErrorState message="Impossible de charger les quiz." onRetry={() => void reload()} /> : null}
      <div className="wcard flush">{!quizzes ? <Skeleton height={160} /> : quizzes.length ? <QuizTable quizzes={quizzes} /> : <Empty icon="bolt" title="Aucun quiz pour cette classe" />}</div>
    </>
  );
}
