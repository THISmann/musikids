import { createSeedState } from "@musikids/demo-data/staff/index";
import { DEFAULT_QUIZ_SETTINGS } from "@musikids/demo-data/staff/teaching";
import type { QuizRow } from "@musikids/demo-data/staff/state";
import { tx, type Pool } from "@musikids/service-kit/db";
import { tables, type HomeworkDoc } from "./state";

const STUDENT_PATHS: Record<string, string> = {
  "hw-clapback-2": "/exercice/clapback?card=2&homework=hw-clapback-2",
};

/**
 * Deux quiz ouverts pour la PWA de démonstration (`/direct/quiz-jeudi`,
 * `/direct/team-intervals`) : questions courtes, rejouables avec le pilote
 * automatique du service `live` quand aucun professeur n'est connecté.
 */
function studentDemoQuizzes(teacherId: string, classId: string, className: string): QuizRow[] {
  const block = (id: string, sourceId: string, kind: QuizRow["blocks"][number]["kind"], title: string, count: number) => ({
    id,
    sourceId,
    kind,
    icon: "headphones" as const,
    title,
    detail: "Démonstration",
    count,
    seconds: 15,
    points: 100,
  });
  return [
    {
      id: "quiz-jeudi",
      teacherId,
      classId,
      className,
      title: "Révisions du jeudi",
      status: "open",
      scheduledAt: null,
      settings: { ...DEFAULT_QUIZ_SETTINGS, mode: "individual" },
      blocks: [block("b1", "durees", "duration", "Durées", 2), block("b2", "lecture-notes", "naming", "Lecture de notes", 1), block("b3", "intervalles-quinte", "interval", "Intervalles", 1), block("b4", "durees", "truefalse", "Vrai ou faux", 1)],
    },
    {
      id: "team-intervals",
      teacherId,
      classId,
      className,
      title: "Les intervalles",
      status: "open",
      scheduledAt: null,
      settings: { ...DEFAULT_QUIZ_SETTINGS, mode: "team", teamAnswer: "captain", teams: "permanent" },
      blocks: [block("b1", "intervalles-quinte", "interval", "Intervalles", 4)],
    },
  ];
}

/** Classes, devoirs, corrections et quiz de démonstration (base vide, `SEED_DEMO=true`). */
export async function seedDemo(pool: Pool, now = Date.now()): Promise<boolean> {
  if ((await tables.classes.count(pool)) > 0) return false;
  const s = createSeedState(now);
  const init1 = s.classes.find((c) => c.id === "c-initiation-1");
  const homework: HomeworkDoc[] = s.homework.map((h) => ({ ...h, studentPath: STUDENT_PATHS[h.id] ?? null }));
  const quizzes = init1 ? [...s.quizzes, ...studentDemoQuizzes(init1.teacherId, init1.id, init1.name)] : s.quizzes;
  const lea = s.students.find((st) => st.code === "LEA-4821");

  await tx(pool, async (db) => {
    await tables.classes.putMany(db, s.classes);
    await tables.homework.putMany(db, homework);
    await tables.corrections.putMany(db, s.corrections);
    await tables.results.putMany(db, s.results.map((r) => ({ id: r.homeworkId, ...r })));
    await tables.quizzes.putMany(db, quizzes);
    await tables.chatLogs.putMany(db, Object.entries(s.chatLogs).map(([id, messages]) => ({ id, messages })));
    await tables.studentStats.putMany(db, s.students.map((st) => ({ id: st.id, homeworkDone: st.homeworkDone, homeworkTotal: st.homeworkTotal })));
    if (lea && init1) {
      await tables.notifications.put(db, { id: "n-lea-welcome", studentId: lea.id, text: "M. Martin t'a ajoutée à sa classe", detail: init1.name, at: now - 2 * 60_000 });
    }
  });
  return true;
}

/** Classe de test du compte enseignant local (`teacher@musikids.fr`), avec l'élève `STU-0001`. */
export const TEST_CLASS_ID = "c-test-orchestre";

/** L'élève de test et quelques élèves de démonstration d'âges, niveaux et instruments variés. */
export const TEST_CLASS_STUDENTS = ["s-stu-0001", "s-lea-4821", "s-noa-3157", "s-ine-9024", "s-ada-6610", "s-eth-7126", "s-chl-7639", "s-osc-5410", "s-man-8763"] as const;

export async function seedTestClass(pool: Pool, now = Date.now()): Promise<void> {
  const existing = await pool.query("SELECT 1 FROM classes WHERE id = $1", [TEST_CLASS_ID]);
  if (existing.rowCount) return;
  const model = createSeedState(now).classes[0];
  if (!model) return;
  await tables.classes.put(pool, {
    ...model,
    id: TEST_CLASS_ID,
    teacherId: "t-test-teacher",
    name: "Orchestre (test)",
    color: "lilac",
    schedule: "Mercredi 14 h",
    coTeacher: null,
    studentIds: [...TEST_CLASS_STUDENTS],
    teams: [],
    groups: [],
    announcements: [],
    submissionRate: 0,
    averageScore: 0,
    weakTopic: null,
    topics: [],
  });
}
