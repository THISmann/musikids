import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { IconButton } from "./Button";
import { ProgressBar } from "./controls";

/** Barre du haut avec retour arrière ; `fallback` si l'historique est vide (PWA ouverte sur un lien). */
export function TopBar({ fallback = "/", children, white = false }: { fallback?: string; children?: ReactNode; white?: boolean }) {
  const navigate = useNavigate();
  return (
    <div className="topbar">
      <IconButton
        icon="back"
        label="Retour"
        tone={white ? "white" : "default"}
        onClick={() => {
          if (window.history.state && (window.history.state as { idx?: number }).idx) void navigate(-1);
          else void navigate(fallback, { replace: true });
        }}
      />
      {children}
    </div>
  );
}

/** Barre d'un exercice : fermer, progression, compteur. */
export function ExerciseBar({ onClose, value, count, children }: { onClose: () => void; value?: number; count?: string; children?: ReactNode }) {
  return (
    <div className="topbar">
      <IconButton icon="close" label="Quitter l'exercice" onClick={onClose} />
      {value !== undefined ? <ProgressBar value={value} wide className="grow" label="Progression" /> : <div className="grow">{children}</div>}
      {value !== undefined && children}
      {count && <span className="t-cap muted">{count}</span>}
    </div>
  );
}
