import { Outlet, useLocation } from "react-router";
import { useSession } from "../../services/session/sessionStore";
import { ButtonLink } from "../../ui/components/Button";
import { Icon } from "../../ui/components/Icon";
import { TopBar } from "../../ui/components/TopBar";
import { LoadingState } from "../shared/states";
import { useWorkshops } from "../shared/useLearningData";

/**
 * Contrôle d'accès des exercices en mode découverte : seuls les exercices
 * marqués gratuits par l'API sont ouverts, à l'adresse exacte. Un lien
 * modifié à la main (autre carte, autre clé) mène à l'invitation à créer
 * un compte. Le serveur applique la même règle pour les données.
 */
export function ExerciseGate() {
  const guest = useSession((s) => s.status === "guest");
  const location = useLocation();
  const { workshops, status } = useWorkshops();

  if (!guest) return <Outlet />;
  if (!workshops && status !== "error") return <LoadingState />;

  const path = location.pathname + location.search;
  const free = workshops?.some((w) => w.exercises.some((e) => e.free && e.path === path)) ?? false;
  if (free) return <Outlet />;

  return (
    <main id="main" className="exercise bg-mint-top">
      <div className="content narrow center">
        <TopBar fallback="/ateliers" />
        <div className="arch a-mint mx-auto mt-24" style={{ width: 96, height: 120, display: "grid", placeItems: "center", color: "var(--teal-700)" }}>
          <Icon name="lock" style={{ width: 44, height: 44 }} />
        </div>
        <h1 className="t-h1 mt-16">Crée ton compte pour cet exercice</h1>
        <p className="t-body muted mt-8">C'est gratuit, et tu gardes tes étoiles du mode découverte.</p>
        <div className="actions stretch">
          <ButtonLink to="/inscription/1" block>
            Créer mon compte
          </ButtonLink>
          <ButtonLink to="/connexion" block variant="soft">
            Me connecter
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
