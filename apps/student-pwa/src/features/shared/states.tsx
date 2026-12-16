import { Button } from "../../ui/components/Button";
import { Spinner } from "../../ui/components/controls";
import { Mascot } from "../../ui/components/Icon";

/** États de chargement et d'erreur communs aux écrans. */
export function LoadingState() {
  return (
    <div className="col" style={{ alignItems: "center", padding: "64px 0" }}>
      <Spinner />
    </div>
  );
}

export function ErrorState({ onRetry, text = "Impossible de charger cette page." }: { onRetry: () => void; text?: string }) {
  return (
    <div className="col center" style={{ alignItems: "center", padding: "48px 0" }} role="alert">
      <Mascot size={80} />
      <p className="t-body mt-16">{text}</p>
      <p className="t-cap muted mt-4">Vérifie ta connexion Internet.</p>
      <Button variant="soft" className="mt-16" onClick={onRetry}>
        Réessayer
      </Button>
    </div>
  );
}
