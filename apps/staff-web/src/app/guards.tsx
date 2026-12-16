import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import type { Role } from "../services/api/contracts/auth";
import { useSession } from "../services/session/sessionStore";

export const HOME_BY_ROLE: Record<Role, string> = {
  teacher: "/prof/tableau-de-bord",
  admin: "/admin/feuilles-de-route",
};

/**
 * Accès réservé à un rôle. Le contrôle réel est fait par le serveur à
 * chaque appel ; ce garde évite seulement d'afficher un écran inutile.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const location = useLocation();
  if (status !== "authenticated" || !user) {
    return <Navigate to="/connexion" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.role !== role) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  return children;
}

export function HomeRedirect() {
  const user = useSession((s) => s.user);
  return <Navigate to={user ? HOME_BY_ROLE[user.role] : "/connexion"} replace />;
}

/** N'accepte qu'un chemin interne de l'espace du rôle (pas de redirection ouverte). */
export function safeReturnPath(from: unknown, role: Role): string {
  const home = HOME_BY_ROLE[role];
  if (typeof from !== "string") return home;
  const prefix = role === "teacher" ? "/prof/" : "/admin/";
  return from.startsWith(prefix) && !from.startsWith("//") && !from.includes("\\") ? from : home;
}
