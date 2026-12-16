import { useCallback } from "react";
import { useNavigate } from "react-router";

/** Quitter un exercice : retour à l'écran précédent, sinon aux ateliers. */
export function useExit(fallback = "/ateliers") {
  const navigate = useNavigate();
  return useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) void navigate(-1);
    else void navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
