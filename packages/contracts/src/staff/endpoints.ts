import { z } from "zod";
import * as A from "./admin";
import { PasswordChangeSchema, ProfilePatchSchema, StaffUserSchema, TwoFactorSetupSchema, type Role } from "./auth";
import * as Cat from "./catalog";
import * as C from "./classes";
import { EmptySchema, IdSchema, OkSchema, StudentCodeSchema, text } from "./common";
import * as H from "./homework";
import * as Q from "./quiz";
import * as S from "./stats";

/**
 * Table unique des points d'accès de l'API adultes. Elle décrit pour
 * chacun : méthode, chemin, rôles autorisés, schéma d'entrée et de sortie.
 *
 * - `HttpApiClient` (espace enseignant) en déduit l'appel réseau et valide
 *   la réponse ;
 * - chaque microservice enregistre ses routes à partir de cette table :
 *   il valide l'entrée, vérifie le rôle, puis valide sa propre sortie ;
 * - le serveur simulé du navigateur applique les mêmes règles.
 */
export type Method = "GET" | "POST" | "PATCH" | "DELETE";

export interface EndpointDef<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> {
  readonly method: Method;
  /** Chemin avec paramètres `:nom`, remplacés par les champs de l'entrée. */
  readonly path: string;
  readonly roles: readonly Role[];
  readonly input: I;
  readonly output: O;
}

const TEACHER = ["teacher"] as const satisfies readonly Role[];
const ADMIN = ["admin"] as const satisfies readonly Role[];
const STAFF = ["teacher", "admin"] as const satisfies readonly Role[];

function def<I extends z.ZodType, O extends z.ZodType>(
  method: Method,
  path: string,
  roles: readonly Role[],
  input: I,
  output: O,
): EndpointDef<I, O> {
  return { method, path, roles, input, output };
}

const { MAX_CLASS_SIZE } = C;
const ClassRef = z.object({ classId: IdSchema });
const StudentRef = z.object({ classId: IdSchema, studentId: IdSchema });

export const endpoints = {
  /* ---------- Compte ---------- */
  "me.update": def("PATCH", "/v1/me", STAFF, ProfilePatchSchema, StaffUserSchema),
  "me.password": def("POST", "/v1/me/password", STAFF, PasswordChangeSchema, OkSchema),
  "me.twoFactor.setup": def("POST", "/v1/me/2fa/setup", STAFF, EmptySchema, TwoFactorSetupSchema),
  "me.twoFactor.enable": def("POST", "/v1/me/2fa", STAFF, z.object({ code: z.string().regex(/^\d{6}$/) }), StaffUserSchema),
  "me.twoFactor.disable": def("POST", "/v1/me/2fa/disable", STAFF, z.object({ password: z.string().min(1).max(200) }), StaffUserSchema),

  /* ---------- Enseignant : classes et élèves (7.x) ---------- */
  "teacher.dashboard": def("GET", "/v1/teacher/dashboard", TEACHER, EmptySchema, C.DashboardSchema),
  "teacher.classes": def("GET", "/v1/teacher/classes", TEACHER, EmptySchema, z.array(C.ClassSummarySchema)),
  "teacher.class": def("GET", "/v1/teacher/classes/:classId", TEACHER, ClassRef, C.ClassDetailSchema),
  "teacher.class.create": def("POST", "/v1/teacher/classes", TEACHER, C.ClassCreateSchema, C.ClassSummarySchema),
  "teacher.class.update": def("PATCH", "/v1/teacher/classes/:classId", TEACHER, C.ClassPatchSchema, C.ClassSummarySchema),
  "teacher.student.lookup": def(
    "GET",
    "/v1/teacher/classes/:classId/lookup",
    TEACHER,
    z.object({ classId: IdSchema, code: StudentCodeSchema }),
    C.StudentLookupSchema,
  ),
  "teacher.student.add": def(
    "POST",
    "/v1/teacher/classes/:classId/students",
    TEACHER,
    z.object({ classId: IdSchema, code: StudentCodeSchema, notifyParent: z.boolean() }),
    C.StudentSchema,
  ),
  "teacher.student.remove": def("DELETE", "/v1/teacher/classes/:classId/students/:studentId", TEACHER, StudentRef, OkSchema),
  "teacher.student.move": def(
    "POST",
    "/v1/teacher/classes/:classId/students/:studentId/move",
    TEACHER,
    StudentRef.extend({ targetClassId: IdSchema }),
    OkSchema,
  ),
  "teacher.student.regenerateSecret": def(
    "POST",
    "/v1/teacher/classes/:classId/students/:studentId/secret",
    TEACHER,
    StudentRef,
    C.SecretImagesSchema,
  ),
  "teacher.student.logoutDevices": def("POST", "/v1/teacher/classes/:classId/students/:studentId/logout", TEACHER, StudentRef, OkSchema),
  "teacher.student.remind": def("POST", "/v1/teacher/students/:studentId/remind", TEACHER, z.object({ studentId: IdSchema }), OkSchema),
  "teacher.team.create": def("POST", "/v1/teacher/classes/:classId/teams", TEACHER, ClassRef.extend({ name: text(40, 2) }), C.TeamSchema),
  "teacher.team.update": def(
    "PATCH",
    "/v1/teacher/classes/:classId/teams/:teamId",
    TEACHER,
    ClassRef.extend({
      teamId: IdSchema,
      name: text(40, 2).optional(),
      memberIds: z.array(IdSchema).max(MAX_CLASS_SIZE).optional(),
      captainId: IdSchema.nullable().optional(),
    }),
    C.TeamSchema,
  ),
  "teacher.team.delete": def("DELETE", "/v1/teacher/classes/:classId/teams/:teamId", TEACHER, ClassRef.extend({ teamId: IdSchema }), OkSchema),
  "teacher.teams.shuffle": def("POST", "/v1/teacher/classes/:classId/teams/shuffle", TEACHER, ClassRef, z.array(C.TeamSchema)),
  "teacher.group.create": def(
    "POST",
    "/v1/teacher/classes/:classId/groups",
    TEACHER,
    ClassRef.extend({ name: text(60, 2), memberIds: z.array(IdSchema).min(1).max(MAX_CLASS_SIZE), origin: text(80).nullable() }),
    C.GroupSchema,
  ),
  "teacher.group.delete": def("DELETE", "/v1/teacher/classes/:classId/groups/:groupId", TEACHER, ClassRef.extend({ groupId: IdSchema }), OkSchema),
  "teacher.announcement.create": def(
    "POST",
    "/v1/teacher/classes/:classId/announcements",
    TEACHER,
    ClassRef.extend({ text: text(500, 3), emailParents: z.boolean() }),
    C.AnnouncementSchema,
  ),
  "teacher.chatLog": def("GET", "/v1/teacher/classes/:classId/chat-log", TEACHER, ClassRef, C.ChatLogSchema),

  /* ---------- Catalogue (8.x) ---------- */
  "catalog.themes": def("GET", "/v1/catalog/themes", STAFF, EmptySchema, z.array(Cat.ThemeSchema)),
  "catalog.categories": def("GET", "/v1/catalog/categories", STAFF, Cat.CategoryQuerySchema, z.array(Cat.CategorySummarySchema)),
  "catalog.category": def("GET", "/v1/catalog/categories/:categoryId", STAFF, z.object({ categoryId: IdSchema }), Cat.CategoryDetailSchema),
  "catalog.favorite": def(
    "POST",
    "/v1/catalog/categories/:categoryId/favorite",
    TEACHER,
    z.object({ categoryId: IdSchema, favorite: z.boolean() }),
    OkSchema,
  ),
  "teacher.roadmap": def(
    "GET",
    "/v1/teacher/roadmaps/:roadmapId",
    TEACHER,
    z.object({ roadmapId: IdSchema, classId: IdSchema }),
    S.RoadmapTrackingSchema,
  ),

  /* ---------- Devoirs et corrections (9.1 à 9.3) ---------- */
  "teacher.assign": def("POST", "/v1/teacher/assignments", TEACHER, H.AssignRequestSchema, z.object({ homeworkId: IdSchema.nullable(), quizId: IdSchema.nullable() })),
  "teacher.homework.list": def("GET", "/v1/teacher/homework", TEACHER, z.object({ classId: IdSchema.optional() }), H.HomeworkListSchema),
  "teacher.homework.results": def("GET", "/v1/teacher/homework/:homeworkId/results", TEACHER, z.object({ homeworkId: IdSchema }), H.ResultsSchema),
  "teacher.homework.override": def("POST", "/v1/teacher/homework/:homeworkId/overrides", TEACHER, H.OverrideSchema, OkSchema),
  "teacher.homework.redo": def("POST", "/v1/teacher/homework/:homeworkId/redo", TEACHER, z.object({ homeworkId: IdSchema }), z.object({ homeworkId: IdSchema })),
  "teacher.corrections": def("GET", "/v1/teacher/corrections", TEACHER, EmptySchema, H.CorrectionQueueSchema),
  "teacher.correction.publish": def("POST", "/v1/teacher/corrections/:correctionId", TEACHER, H.CorrectionPublishSchema, OkSchema),

  /* ---------- Quiz en direct (9.4 à 9.7) ---------- */
  "teacher.quizzes": def("GET", "/v1/teacher/quizzes", TEACHER, EmptySchema, z.array(Q.QuizSchema)),
  "teacher.quiz": def("GET", "/v1/teacher/quizzes/:quizId", TEACHER, z.object({ quizId: IdSchema }), Q.QuizSchema),
  "teacher.quiz.sources": def("GET", "/v1/teacher/quiz-sources", TEACHER, z.object({ query: z.string().max(80).optional() }), z.array(Q.QuizSourceSchema)),
  "teacher.quiz.create": def("POST", "/v1/teacher/quizzes", TEACHER, z.object({ classId: IdSchema, title: text(80, 2) }), Q.QuizSchema),
  "teacher.quiz.update": def("PATCH", "/v1/teacher/quizzes/:quizId", TEACHER, Q.QuizUpdateSchema, Q.QuizSchema),
  "teacher.quiz.open": def("POST", "/v1/teacher/quizzes/:quizId/open", TEACHER, z.object({ quizId: IdSchema }), Q.QuizSchema),

  /* ---------- Statistiques (9.8) ---------- */
  "teacher.stats": def("GET", "/v1/teacher/stats", TEACHER, S.StatsQuerySchema, S.ClassStatsSchema),

  /* ---------- Administration : feuilles de route et cours (10.x) ---------- */
  "admin.roadmaps": def("GET", "/v1/admin/roadmaps", ADMIN, EmptySchema, z.array(A.RoadmapSummarySchema)),
  "admin.roadmap": def("GET", "/v1/admin/roadmaps/:roadmapId", ADMIN, z.object({ roadmapId: IdSchema }), A.RoadmapSchema),
  "admin.roadmap.create": def("POST", "/v1/admin/roadmaps", ADMIN, A.RoadmapCreateSchema, A.RoadmapSummarySchema),
  "admin.roadmap.update": def("PATCH", "/v1/admin/roadmaps/:roadmapId", ADMIN, A.RoadmapUpdateSchema, A.RoadmapSchema),
  "admin.roadmap.publish": def("POST", "/v1/admin/roadmaps/:roadmapId/publish", ADMIN, A.PublishRequestSchema, A.RoadmapSchema),
  "admin.course": def("GET", "/v1/admin/courses/:courseId", ADMIN, z.object({ courseId: IdSchema }), A.CourseSchema),
  "admin.course.update": def("PATCH", "/v1/admin/courses/:courseId", ADMIN, A.CourseUpdateSchema, A.CourseSchema),
  "admin.questionBank": def("GET", "/v1/admin/question-banks/:bankId", ADMIN, z.object({ bankId: IdSchema }), A.QuestionBankSchema),
  "admin.question.save": def("POST", "/v1/admin/question-banks/:bankId/questions", ADMIN, A.QuestionSaveSchema, A.QuestionBankSchema),
  "admin.question.delete": def(
    "DELETE",
    "/v1/admin/question-banks/:bankId/questions/:questionId",
    ADMIN,
    z.object({ bankId: IdSchema, questionId: IdSchema }),
    A.QuestionBankSchema,
  ),
  "admin.courses": def("GET", "/v1/admin/courses", ADMIN, EmptySchema, z.array(A.CourseSummarySchema)),
  "admin.workshops": def("GET", "/v1/admin/workshops", ADMIN, EmptySchema, z.array(A.WorkshopSchema)),

  /* ---------- Administration : exercices et recueils (11.x) ---------- */
  "admin.themes": def("GET", "/v1/admin/themes", ADMIN, EmptySchema, z.array(A.AdminThemeSchema)),
  "admin.category.save": def("POST", "/v1/admin/categories", ADMIN, A.CategorySaveSchema, z.array(A.AdminThemeSchema)),
  "admin.exercise": def("GET", "/v1/admin/exercises/:exerciseId", ADMIN, z.object({ exerciseId: IdSchema }), A.AdminExerciseSchema),
  "admin.exercise.save": def("PATCH", "/v1/admin/exercises/:exerciseId", ADMIN, A.ExerciseSaveSchema, A.AdminExerciseSchema),
  "admin.collections": def("GET", "/v1/admin/collections", ADMIN, EmptySchema, z.array(A.CollectionSchema)),
  "admin.collection.verify": def(
    "POST",
    "/v1/admin/collections/:collectionId/entries/:entryId",
    ADMIN,
    A.CollectionVerifySchema,
    z.array(A.CollectionSchema),
  ),
  "admin.canon": def("GET", "/v1/admin/canons/:canonId", ADMIN, z.object({ canonId: IdSchema }), A.CanonSchema),
  "admin.canon.save": def("PATCH", "/v1/admin/canons/:canonId", ADMIN, A.CanonSaveSchema, A.CanonSchema),

  /* ---------- Administration : comptes, sons, modération, suivi (12.x) ---------- */
  "admin.teachers": def("GET", "/v1/admin/teachers", ADMIN, EmptySchema, z.array(A.TeacherAccountSchema)),
  "admin.teacher.invite": def("POST", "/v1/admin/teachers", ADMIN, A.TeacherInviteSchema, A.TeacherAccountSchema),
  "admin.teacher.update": def("PATCH", "/v1/admin/teachers/:teacherId", ADMIN, A.TeacherPatchSchema, A.TeacherAccountSchema),
  "admin.instruments": def("GET", "/v1/admin/instruments", ADMIN, EmptySchema, z.array(A.InstrumentSchema)),
  "admin.instrument.update": def("PATCH", "/v1/admin/instruments/:instrumentId", ADMIN, A.InstrumentPatchSchema, A.InstrumentSchema),
  "admin.moderation": def("GET", "/v1/admin/moderation", ADMIN, EmptySchema, z.array(A.ReportSchema)),
  "admin.moderation.resolve": def("POST", "/v1/admin/moderation/:reportId", ADMIN, A.ReportResolveSchema, z.array(A.ReportSchema)),
  "admin.stats": def("GET", "/v1/admin/stats", ADMIN, EmptySchema, A.GlobalStatsSchema),
  "admin.journal": def("GET", "/v1/admin/journal", ADMIN, A.JournalQuerySchema, z.array(A.JournalEntrySchema)),
} as const satisfies Record<string, EndpointDef>;

export type Endpoints = typeof endpoints;
export type EndpointName = keyof Endpoints;
export type EndpointInput<K extends EndpointName> = z.input<Endpoints[K]["input"]>;
export type EndpointOutput<K extends EndpointName> = z.output<Endpoints[K]["output"]>;
