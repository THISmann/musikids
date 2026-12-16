import { createRng, randomInt } from "@musikids/music-core/music/random";
import type { QuizBlock, QuizSettings } from "@musikids/contracts/staff/quiz";
import type { ClassRow, CorrectionRow, HomeworkRow, QuizRow, ResultsRow, StudentRow } from "./state";
import { DAY, TEACHER_ID } from "./people";

const HOUR = 3_600_000;

/** Prochaine occurrence d'un jour de semaine (0 = dimanche) à une heure donnée. */
export function nextWeekday(now: number, weekday: number, hour: number): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  while (d.getDay() !== weekday || d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

function atHour(time: number, hour: number): number {
  const d = new Date(time);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

/** Graine stable tirée d'un texte (FNV-1a). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const QUESTIONS_PER_RESULT = 12;

/**
 * Grille de résultats déterministe : chaque élève a un niveau cible, chaque
 * question une difficulté ; on en déduit le nombre de notes justes sur 4.
 */
export function generateResults(homework: HomeworkRow, students: StudentRow[], targets: Record<string, number> = {}): ResultsRow {
  const rng = createRng(hashSeed(homework.id));
  const difficulty = Array.from({ length: QUESTIONS_PER_RESULT }, (_, q) => (q === 7 ? 0.28 : q === 3 ? 0.18 : randomInt(rng, -8, 14) / 100));
  const audience = students.filter((s) => homework.audienceIds.includes(s.id));
  const submittedIds = new Set(audience.slice(0, homework.submitted).map((s) => s.id));
  const rows = audience.map((s) => {
    const target = (targets[s.firstName] ?? (s.skills[3] ?? 70)) / 100;
    const points = difficulty.map((d) => {
      if (!submittedIds.has(s.id)) return null;
      const p = Math.max(0, Math.min(1, target - d + (rng() - 0.5) * 0.3));
      return Math.round(p * 4);
    });
    return { studentId: s.id, points, overrides: {} };
  });
  return {
    homeworkId: homework.id,
    levelId: homework.title.includes("fa") ? "bass-1" : "treble-2",
    avgMinutes: 4 + randomInt(rng, 0, 4),
    worstNote: homework.title.includes("fa") ? "La3" : "Si4",
    insight: homework.title.includes("fa")
      ? "La moitié du groupe confond La3 et Si3 (2ᵉ et 3ᵉ interlignes). Proposez l'exercice « Fa, Sol, La » avant le niveau 2."
      : "La question 8 a été la plus manquée : la note sur la ligne supplémentaire. Revoyez-la en classe.",
    rows,
  };
}

function block(id: string, sourceId: string, kind: QuizBlock["kind"], icon: QuizBlock["icon"], title: string, detail: string, count: number, seconds: number, points: number): QuizBlock {
  return { id, sourceId, kind, icon, title, detail, count, seconds, points };
}

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  mode: "team",
  teamAnswer: "captain",
  teams: "permanent",
  sound: "teacher",
  speedBonus: true,
  intermediateRanking: false,
};

export function seedTeaching(now: number, classes: ClassRow[], students: StudentRow[]) {
  const cls = (id: string) => classes.find((c) => c.id === id) as ClassRow;
  const init1 = cls("c-initiation-1");
  const init2 = cls("c-initiation-2");
  const cycle1 = cls("c-cycle-1-2");
  const eveil = cls("c-eveil-6");
  const byName = (name: string) => students.find((s) => s.firstName === name && init1.studentIds.includes(s.id)) as StudentRow;
  const group = init1.groups[0];
  const groupIds = group?.memberIds ?? [];

  const hw = (h: Omit<HomeworkRow, "teacherId">): HomeworkRow => ({ teacherId: TEACHER_ID, ...h });
  const homework: HomeworkRow[] = [
    hw({ id: "hw-clapback-2", title: "Clapback · carte 2", subtitle: "Lignes 1 à 5 · 2 essais", kind: "exercise", classId: init1.id, audienceLabel: "Initiation 1", audienceIds: init1.studentIds, publishAt: now - 5 * DAY, dueAt: atHour(now + 2 * DAY, 18), submitted: 11, expected: 18, toCorrect: 0, autoCorrected: true, status: "active", hasResults: true }),
    hw({ id: "hw-frere-jacques", title: "Chanter Frère Jacques", subtitle: "Enregistrement · 2 essais", kind: "recording", classId: init1.id, audienceLabel: "Initiation 1", audienceIds: init1.studentIds, publishAt: now - 6 * DAY, dueAt: atHour(now + 1 * DAY, 18), submitted: 14, expected: 18, toCorrect: 5, autoCorrected: false, status: "active", hasResults: false }),
    hw({ id: "hw-canon-12", title: "Canon n° 12 · voix 2", subtitle: "Exercice en équipe", kind: "exercise", classId: cycle1.id, audienceLabel: "Cycle 1 · 4 équipes", audienceIds: cycle1.studentIds, publishAt: now - 3 * DAY, dueAt: atHour(now + 3 * DAY, 18), submitted: 2, expected: 4, toCorrect: 1, autoCorrected: false, status: "active", hasResults: false }),
    hw({ id: "hw-relire-blanche", title: "Relire « La blanche et la ronde »", subtitle: "Cours · étape 7", kind: "course", classId: init1.id, audienceLabel: "6 élèves", audienceIds: init1.studentIds.slice(0, 6), publishAt: now - 2 * DAY, dueAt: atHour(now + 2 * DAY, 18), submitted: 4, expected: 6, toCorrect: 0, autoCorrected: true, status: "active", hasResults: false }),
    hw({ id: "hw-serie-init2", title: "Série : lecture, clapback, intervalles", subtitle: "3 exercices · 15 min", kind: "series", classId: init2.id, audienceLabel: "Initiation 2", audienceIds: init2.studentIds, publishAt: now - 4 * DAY, dueAt: atHour(now + 1 * DAY, 18), submitted: 9, expected: 15, toCorrect: 0, autoCorrected: true, status: "active", hasResults: true }),
    hw({ id: "hw-gamme-do", title: "Exercice écrit : recopier la gamme de Do", subtitle: "Photo du cahier", kind: "photo", classId: eveil.id, audienceLabel: "Éveil 6 ans", audienceIds: eveil.studentIds, publishAt: now - 2 * DAY, dueAt: atHour(now + 4 * DAY, 10), submitted: 3, expected: 10, toCorrect: 1, autoCorrected: false, status: "active", hasResults: false }),
    hw({ id: "hw-cle-fa-12", title: "Clé de fa · niveaux 1 et 2", subtitle: "Catégorie · 12 questions", kind: "category", classId: init1.id, audienceLabel: `Groupe « ${group?.name ?? "Clé de fa"} »`, audienceIds: groupIds, publishAt: nextWeekday(now, 1, 8), dueAt: nextWeekday(now, 1, 8) + 3 * DAY, submitted: 0, expected: groupIds.length, toCorrect: 0, autoCorrected: true, status: "scheduled", hasResults: false }),
    hw({ id: "hw-intervalles-init2", title: "Intervalles · quinte et quarte", subtitle: "Catégorie · 10 questions", kind: "category", classId: init2.id, audienceLabel: "Initiation 2", audienceIds: init2.studentIds, publishAt: now + 5 * DAY, dueAt: now + 9 * DAY, submitted: 0, expected: init2.studentIds.length, toCorrect: 0, autoCorrected: true, status: "scheduled", hasResults: false }),
    hw({ id: "hw-cle-fa-reperes", title: "Clé de fa · premiers repères", subtitle: "Niveau 1 · 12 portées", kind: "category", classId: init1.id, audienceLabel: `Groupe « ${group?.name ?? "Clé de fa"} »`, audienceIds: groupIds, publishAt: now - 9 * DAY, dueAt: now - 2 * DAY, submitted: groupIds.length, expected: groupIds.length, toCorrect: 0, autoCorrected: true, status: "done", hasResults: true }),
    hw({ id: "hw-draft-dictee", title: "Dictée · Au clair de la lune", subtitle: "Brouillon · Mélodies", kind: "exercise", classId: init1.id, audienceLabel: "Initiation 1", audienceIds: init1.studentIds, publishAt: now + 7 * DAY, dueAt: now + 10 * DAY, submitted: 0, expected: 18, toCorrect: 0, autoCorrected: true, status: "draft", hasResults: false }),
  ];

  const doneTitles: [string, string, ClassRow][] = [
    ["Lecture de notes · niveau 1", "Catégorie", init1], ["Durées des notes", "Exercice", init1], ["Pulsation · carte 1", "Exercice", eveil],
    ["Aigu ou grave ?", "Catégorie", eveil], ["Intervalles · seconde et octave", "Catégorie", init2], ["Clapback · carte 1", "Exercice", init1],
    ["Dictée rythmique · noires", "Exercice", init2], ["Accords parfaits", "Catégorie", cycle1], ["Lecture rythmique · 3/4", "Exercice", cycle1],
    ["Écris le nom des notes · clé de sol", "Catégorie", init1], ["Long ou court ?", "Catégorie", eveil], ["Majeur ou mineur ?", "Catégorie", cycle1],
    ["Gammes majeures · Do et Sol", "Exercice", cycle1],
  ];
  doneTitles.forEach(([title, label, c], i) => {
    const total = c.studentIds.length;
    homework.push(
      hw({ id: `hw-done-${String(i + 1)}`, title, subtitle: `${label} · terminé`, kind: label === "Catégorie" ? "category" : "exercise", classId: c.id, audienceLabel: c.name, audienceIds: c.studentIds, publishAt: now - (40 - i * 2) * DAY, dueAt: now - (33 - i * 2) * DAY, submitted: total - (i % 3), expected: total, toCorrect: 0, autoCorrected: true, status: "done", hasResults: true }),
    );
  });

  const results: ResultsRow[] = [];
  const reperes = homework.find((h) => h.id === "hw-cle-fa-reperes");
  if (reperes) results.push(generateResults(reperes, students, { Jade: 71, Rose: 42, Malo: 83, Adam: 92, Noah: 54 }));

  const instructions = "Chante « Frère Jacques » en entier, sans t'arrêter. Tu peux écouter le modèle avant d'enregistrer. Tu as 2 essais : je garde le meilleur.";
  const singing = (student: StudentRow, i: number, extra: Partial<CorrectionRow>): CorrectionRow => ({
    id: `co-fj-${student.code.toLowerCase()}`,
    teacherId: TEACHER_ID,
    homeworkId: "hw-frere-jacques",
    homeworkTitle: "Chanter Frère Jacques",
    className: init1.name,
    studentId: student.id,
    firstName: student.firstName,
    tone: student.tone,
    kind: "audio",
    submittedAt: now - (i + 1) * 5 * HOUR,
    durationSec: 58,
    late: false,
    device: student.device ?? "Ordinateur",
    attempt: 1,
    attemptsAllowed: 2,
    instructions,
    melody: "frere-jacques",
    analysis: { pitch: 80, tempo: 88, warning: null },
    skills: ["Justesse", "Rythme", "Mémoire du texte"],
    status: "pending",
    review: null,
    ...extra,
  });

  const corrections: CorrectionRow[] = [
    singing(byName("Noah"), 0, { durationSec: 58, analysis: { pitch: 82, tempo: 91, warning: "« Sonnez les matines » (0:31 à 0:38) : la voix monte un peu trop haut." } }),
    singing(byName("Inès"), 1, { durationSec: 62, analysis: { pitch: 90, tempo: 86, warning: null } }),
    singing(byName("Sacha"), 2, { durationSec: 47, attempt: 2, analysis: { pitch: 76, tempo: 93, warning: "Fin écourtée : le dernier « Ding, dang, dong » manque." } }),
    singing(byName("Tom"), 3, { durationSec: 55, analysis: { pitch: 84, tempo: 79, warning: "Tempo qui accélère dans la 2ᵉ moitié." } }),
    singing(byName("Malo"), 4, { durationSec: 60, late: true, analysis: { pitch: 71, tempo: 88, warning: "Justesse fragile sur « Dormez-vous ? »." } }),
  ];

  const ethan = students.find((s) => s.id === cycle1.studentIds[0]);
  if (ethan) {
    corrections.push({
      ...singing(ethan, 5, {}),
      id: "co-canon-12",
      homeworkId: "hw-canon-12",
      homeworkTitle: "Canon n° 12 · voix 2",
      className: cycle1.name,
      durationSec: 44,
      instructions: "Enregistrez la voix 2 du canon pendant que l'application joue la voix 1. Gardez bien votre voix !",
      melody: "canon",
      analysis: { pitch: 86, tempo: 94, warning: "Entrée de la voix 2 un peu en avance (mesure 5)." },
      skills: ["Tenue de la voix", "Rythme", "Départ"],
    });
  }
  const leon = students.find((s) => s.id === eveil.studentIds[0]);
  if (leon) {
    corrections.push({
      ...singing(leon, 6, {}),
      id: "co-gamme-do",
      homeworkId: "hw-gamme-do",
      homeworkTitle: "Exercice écrit : recopier la gamme de Do",
      className: eveil.name,
      kind: "photo",
      durationSec: 0,
      attemptsAllowed: 1,
      instructions: "Recopie la gamme de Do sur ton cahier, de Do à Do, puis prends une photo bien nette.",
      melody: "gamme-do",
      analysis: null,
      skills: ["Placement des notes", "Soin"],
    });
  }
  // Léa sert aux tests du parcours élève (enregistrement) : on la laisse « à rendre » sur Frère Jacques.
  ["Théo", "Adam", "Mila", "Lina", "Zoé", "Nina", "Hugo", "Alice", "Jade"].forEach((name, i) => {
    corrections.push(singing(byName(name), 8 + i, { status: "published", analysis: { pitch: 78 + i * 2, tempo: 85 + (i % 3) * 3, warning: null } }));
  });

  const thursday = nextWeekday(now, 4, 17);
  const quizzes: QuizRow[] = [
    {
      id: "qz-jeudi",
      teacherId: TEACHER_ID,
      classId: init1.id,
      className: init1.name,
      title: "Quiz du jeudi",
      status: "scheduled",
      scheduledAt: thursday,
      settings: DEFAULT_QUIZ_SETTINGS,
      blocks: [
        block("b1", "intervalles-quinte", "interval", "headphones", "Intervalles", "Quinte, quarte ou octave · à l'écoute", 3, 20, 100),
        block("b2", "durees", "duration", "music", "Durées", "Combien de temps dure cette note ?", 2, 15, 100),
        block("b3", "lecture-notes", "naming", "edit", "Portée clé de sol", "Nommer 4 notes · niveau 2", 1, 45, 200),
        block("b4", "dictee-melodique", "dictation", "headphones", "Dictée", "3 notes conjointes", 1, 60, 200),
        block("b5", "clapback-une-main", "clapback", "hash", "Clapback", "Combien de sons ? · carte 2", 2, 20, 150),
        block("b6", "durees", "truefalse", "check", "Vrai ou faux", "Une question de théorie", 1, 15, 100),
        block("b7", "canons-rythmiques", "canon", "users", "Canon", "En équipe : chaque élève tient sa voix", 2, 90, 300),
      ],
    },
    {
      id: "qz-mardi",
      teacherId: TEACHER_ID,
      classId: cycle1.id,
      className: cycle1.name,
      title: "Quiz du mardi",
      status: "done",
      scheduledAt: now - 2 * DAY,
      settings: { ...DEFAULT_QUIZ_SETTINGS, teamAnswer: "vote" },
      blocks: [
        block("b1", "intervalles-tierces", "interval", "headphones", "Intervalles", "Tierces", 4, 20, 100),
        block("b2", "accords-parfaits", "interval", "headphones", "Accords", "Majeur ou mineur", 4, 20, 100),
      ],
    },
    {
      id: "qz-init2",
      teacherId: TEACHER_ID,
      classId: init2.id,
      className: init2.name,
      title: "Révisions intervalles",
      status: "draft",
      scheduledAt: null,
      settings: { ...DEFAULT_QUIZ_SETTINGS, mode: "individual" },
      blocks: [block("b1", "intervalles-quinte", "interval", "headphones", "Intervalles", "Quinte et quarte", 5, 20, 100)],
    },
  ];

  return { homework, corrections, results, quizzes };
}
