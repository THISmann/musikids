import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useSession } from "../services/session/sessionStore";

/**
 * Gardes de navigation. Elles améliorent l'expérience (on n'affiche pas un
 * écran inutilisable) mais ne protègent rien : c'est l'API qui refuse les
 * données à un utilisateur non connecté.
 */

/** Écrans d'accueil : un élève déjà lancé va directement à l'accueil. */
export function StartGate({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  if (status === "authenticated" || status === "guest") return <Navigate to="/accueil" replace />;
  return children;
}

/** Espace d'apprentissage : compte ou mode découverte requis. */
export function RequireStarted() {
  const status = useSession((s) => s.status);
  const location = useLocation();
  if (status === "anonymous") return <Navigate to="/commencer" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Fonctions de classe : compte requis. En mode découverte, retour aux classes (écran verrouillé). */
export function RequireAccount({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  if (status === "authenticated") return children;
  if (status === "guest") return <Navigate to="/classes" replace />;
  return <Navigate to="/connexion" replace />;
}
