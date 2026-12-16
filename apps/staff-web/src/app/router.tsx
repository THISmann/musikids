import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { createBrowserRouter, Navigate } from "react-router";
import { LoginPage } from "../features/auth/LoginPage";
import { StaffShell } from "../ui/layout/StaffShell";
import { PageSkeleton } from "../ui/components/primitives";
import { HomeRedirect, RequireRole } from "./guards";
import { NotFoundPage, RouteError } from "./RouteError";

function Lazy({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mbody">
          <PageSkeleton />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

/** Écran chargé à la demande (un fichier par écran). */
function page(load: () => Promise<{ default: ComponentType }>) {
  const Component = lazy(load);
  return (
    <Lazy>
      <Component />
    </Lazy>
  );
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <HomeRedirect /> },
      { path: "/connexion", element: <LoginPage /> },

      /* ---------- Espace enseignant ---------- */
      {
        path: "/prof",
        element: (
          <RequireRole role="teacher">
            <StaffShell role="teacher" />
          </RequireRole>
        ),
        children: [
          { index: true, element: <Navigate to="tableau-de-bord" replace /> },
          { path: "tableau-de-bord", element: page(() => import("../features/teacher/DashboardPage")) },
          { path: "classes", element: page(() => import("../features/teacher/classes/ClassesPage")) },
          { path: "classes/:classId/:tab?", element: page(() => import("../features/teacher/classes/ClassPage")) },
          { path: "catalogue", element: page(() => import("../features/teacher/catalog/CatalogPage")) },
          { path: "catalogue/:categoryId", element: page(() => import("../features/teacher/catalog/CategoryPage")) },
          { path: "donner", element: page(() => import("../features/teacher/catalog/AssignPage")) },
          { path: "feuilles-de-route/:roadmapId", element: page(() => import("../features/teacher/catalog/RoadmapTrackingPage")) },
          { path: "devoirs", element: page(() => import("../features/teacher/homework/HomeworkPage")) },
          { path: "devoirs/:homeworkId/resultats", element: page(() => import("../features/teacher/homework/ResultsPage")) },
          { path: "corrections/:correctionId?", element: page(() => import("../features/teacher/homework/CorrectionsPage")) },
          { path: "quiz", element: page(() => import("../features/teacher/quiz/QuizListPage")) },
          { path: "quiz/:quizId", element: page(() => import("../features/teacher/quiz/QuizComposerPage")) },
          { path: "quiz/:quizId/attente", element: page(() => import("../features/teacher/quiz/LobbyPage")) },
          { path: "quiz/:quizId/direct", element: page(() => import("../features/teacher/quiz/PilotPage")) },
          { path: "statistiques", element: page(() => import("../features/teacher/stats/StatsPage")) },
          { path: "orchestre", element: page(() => import("../features/teacher/orchestra/OrchestraPage")) },
          { path: "lecteur", element: page(() => import("../features/teacher/reader/MusicXmlReaderPage")) },
          { path: "arrangements", element: page(() => import("../features/teacher/arrangements/ArrangementsPage")) },
          { path: "pratique", element: page(() => import("../features/teacher/practice/PracticePage")) },
          { path: "parametres", element: page(() => import("../features/account/SettingsPage")) },
        ],
      },
      {
        path: "/prof/quiz/:quizId/projection",
        element: <RequireRole role="teacher">{page(() => import("../features/teacher/quiz/ProjectionPage"))}</RequireRole>,
      },

      /* ---------- Back-office administrateur ---------- */
      {
        path: "/admin",
        element: (
          <RequireRole role="admin">
            <StaffShell role="admin" />
          </RequireRole>
        ),
        children: [
          { index: true, element: <Navigate to="feuilles-de-route" replace /> },
          { path: "feuilles-de-route", element: page(() => import("../features/admin/roadmaps/RoadmapsPage")) },
          { path: "feuilles-de-route/:roadmapId", element: page(() => import("../features/admin/roadmaps/RoadmapEditorPage")) },
          { path: "cours", element: page(() => import("../features/admin/courses/CoursesPage")) },
          { path: "cours/:courseId", element: page(() => import("../features/admin/courses/CourseEditorPage")) },
          { path: "banques/:bankId", element: page(() => import("../features/admin/courses/QuestionBankPage")) },
          { path: "ateliers", element: page(() => import("../features/admin/exercises/WorkshopsPage")) },
          { path: "exercices", element: page(() => import("../features/admin/exercises/ThemesPage")) },
          { path: "exercices/:exerciseId", element: page(() => import("../features/admin/exercises/ExerciseEditorPage")) },
          { path: "recueils", element: page(() => import("../features/admin/exercises/CollectionsPage")) },
          { path: "canons/:canonId", element: page(() => import("../features/admin/exercises/CanonEditorPage")) },
          { path: "enseignants", element: page(() => import("../features/admin/accounts/TeachersPage")) },
          { path: "instruments", element: page(() => import("../features/admin/accounts/InstrumentsPage")) },
          { path: "moderation", element: page(() => import("../features/admin/accounts/ModerationPage")) },
          { path: "statistiques", element: page(() => import("../features/admin/accounts/GlobalStatsPage")) },
          { path: "journal", element: page(() => import("../features/admin/accounts/JournalPage")) },
          { path: "parametres", element: page(() => import("../features/account/SettingsPage")) },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);
