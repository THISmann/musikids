import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router";
import { Spinner } from "../ui/components/controls";
import { AppShell } from "./layout/AppShell";
import { RequireAccount, RequireStarted, StartGate } from "./guards";
import { RouteError } from "./RouteError";

// Écrans d'entrée et onglets : chargés tout de suite (premier affichage rapide).
import { WelcomePage } from "../features/onboarding/WelcomePage";
import { InstallPage } from "../features/onboarding/InstallPage";
import { StartChoicePage } from "../features/onboarding/StartChoicePage";
import { LoginPage } from "../features/auth/LoginPage";
import { HomePage } from "../features/home/HomePage";
import { ModulesPage } from "../features/courses/ModulesPage";
import { RoadmapPage } from "../features/courses/RoadmapPage";
import { WorkshopsPage } from "../features/workshops/WorkshopsPage";
import { WorkshopThemePage } from "../features/workshops/WorkshopThemePage";
import { ClassesPage } from "../features/classes/ClassesPage";
import { ExerciseGate } from "../features/exercises/ExerciseGate";

// Écrans plus lourds : chargés à la demande.
const SignupPage = lazy(() => import("../features/signup/SignupPage"));
const SignupDonePage = lazy(() => import("../features/signup/SignupDonePage"));
const CalibrationPage = lazy(() => import("../features/calibration/CalibrationPage"));
const ParentPage = lazy(() => import("../features/parent/ParentPage"));
const StepPage = lazy(() => import("../features/courses/StepPage"));
const ClassDetailPage = lazy(() => import("../features/classes/ClassDetailPage"));
const HomeworkPage = lazy(() => import("../features/homework/HomeworkPage"));
const RecordingPage = lazy(() => import("../features/homework/RecordingPage"));
const LiveQuizPage = lazy(() => import("../features/live/LiveQuizPage"));
const ProfilePage = lazy(() => import("../features/profile/ProfilePage"));
const EarQuizPage = lazy(() => import("../features/exercises/ear/EarQuizPage"));
const ClapbackPage = lazy(() => import("../features/exercises/clapback/ClapbackPage"));
const TwoHandsPage = lazy(() => import("../features/exercises/clapback/TwoHandsPage"));
const CanonPage = lazy(() => import("../features/exercises/clapback/CanonPage"));
const RhythmCardsPage = lazy(() => import("../features/exercises/reading/RhythmCardsPage"));
const RhythmReadingPage = lazy(() => import("../features/exercises/reading/RhythmReadingPage"));
const OrchestraListPage = lazy(() => import("../features/orchestra/OrchestraListPage"));
const MusicXmlReaderPage = lazy(() => import("../features/reader/MusicXmlReaderPage"));
const OrchestraPartPage = lazy(() => import("../features/orchestra/OrchestraPartPage"));
const CanonListPage = lazy(() => import("../features/exercises/canon/CanonListPage"));
const CanonScorePage = lazy(() => import("../features/exercises/canon/CanonScorePage"));
const MetronomePage = lazy(() => import("../features/metronome/MetronomePage"));
const RhythmDictationPage = lazy(() => import("../features/exercises/clapback/RhythmDictationPage"));
const NoteNamingPage = lazy(() => import("../features/exercises/reading/NoteNamingPage"));
const DictationPage = lazy(() => import("../features/exercises/dictation/DictationPage"));
const DailyPage = lazy(() => import("../features/daily/DailyPage"));
const PlayPage = lazy(() => import("../features/daily/PlayPage"));
const NotFoundPage = lazy(() => import("./NotFoundPage"));

function Lazy({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="center-screen">
          <Spinner />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      { path: "/", element: <StartGate><WelcomePage /></StartGate> },
      { path: "/installer", element: <InstallPage /> },
      { path: "/commencer", element: <StartGate><StartChoicePage /></StartGate> },
      { path: "/connexion", element: <LoginPage /> },
      { path: "/inscription/:step?", element: <Lazy><SignupPage /></Lazy> },
      { path: "/bienvenue", element: <RequireAccount><Lazy><SignupDonePage /></Lazy></RequireAccount> },
      { path: "/parent", element: <Lazy><ParentPage /></Lazy> },
      {
        element: <RequireStarted />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: "/accueil", element: <HomePage /> },
              { path: "/cours", element: <ModulesPage /> },
              { path: "/cours/:moduleId", element: <RoadmapPage /> },
              { path: "/ateliers", element: <WorkshopsPage /> },
              { path: "/ateliers/:themeId", element: <WorkshopThemePage /> },
              { path: "/classes", element: <ClassesPage /> },
              { path: "/classes/:classId", element: <RequireAccount><Lazy><ClassDetailPage /></Lazy></RequireAccount> },
              { path: "/devoirs", element: <RequireAccount><Lazy><HomeworkPage /></Lazy></RequireAccount> },
              { path: "/quotidien", element: <RequireAccount><Lazy><DailyPage /></Lazy></RequireAccount> },
              { path: "/orchestre", element: <RequireAccount><Lazy><OrchestraListPage /></Lazy></RequireAccount> },
              { path: "/lecteur", element: <Lazy><MusicXmlReaderPage /></Lazy> },
              { path: "/profil", element: <Lazy><ProfilePage /></Lazy> },
            ],
          },
          { path: "/quotidien/jouer", element: <RequireAccount><Lazy><PlayPage /></Lazy></RequireAccount> },
          { path: "/metronome", element: <Lazy><MetronomePage /></Lazy> },
          { path: "/calibration", element: <Lazy><CalibrationPage /></Lazy> },
          { path: "/cours/:moduleId/etape/:stepId", element: <Lazy><StepPage /></Lazy> },
          {
            element: <ExerciseGate />,
            children: [
              { path: "/exercice/oreille/:game", element: <Lazy><EarQuizPage /></Lazy> },
              { path: "/exercice/clapback", element: <Lazy><ClapbackPage /></Lazy> },
              { path: "/exercice/clapback-deux-mains", element: <Lazy><TwoHandsPage /></Lazy> },
              { path: "/exercice/lecture-rythmique", element: <Lazy><RhythmCardsPage /></Lazy> },
              { path: "/exercice/lecture-rythmique/:card", element: <Lazy><RhythmReadingPage /></Lazy> },
              { path: "/exercice/canon", element: <Lazy><CanonListPage /></Lazy> },
              { path: "/exercice/canon/rythme", element: <Lazy><CanonPage /></Lazy> },
              { path: "/exercice/canon/:scoreId", element: <Lazy><CanonScorePage /></Lazy> },
              { path: "/exercice/dictee-rythmique", element: <Lazy><RhythmDictationPage /></Lazy> },
              { path: "/exercice/lecture-notes", element: <Lazy><NoteNamingPage /></Lazy> },
              { path: "/exercice/dictee", element: <Lazy><DictationPage /></Lazy> },
            ],
          },
          { path: "/orchestre/:scoreId", element: <RequireAccount><Lazy><OrchestraPartPage /></Lazy></RequireAccount> },
          { path: "/devoirs/:homeworkId/enregistrer", element: <RequireAccount><Lazy><RecordingPage /></Lazy></RequireAccount> },
          { path: "/direct/:quizId", element: <RequireAccount><Lazy><LiveQuizPage /></Lazy></RequireAccount> },
        ],
      },
      { path: "*", element: <Lazy><NotFoundPage /></Lazy> },
    ],
  },
]);
