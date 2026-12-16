import { useLocation, useNavigate } from "react-router";
import { Button } from "../../../ui/components/Button";
import { Icon } from "../../../ui/components/Icon";

/**
 * Proposé avant le premier exercice de rythme si le son n'a jamais été
 * réglé : sans calibration, les frappes seraient jugées en retard.
 */
export function CalibrationPrompt({ onSkip }: { onSkip: () => void }) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div className="notice amber mt-16" role="status" style={{ alignItems: "flex-start" }}>
      <Icon name="speaker" size="sm" />
      <div className="grow">
        <div className="t-label">Règle d'abord le son (30 secondes)</div>
        <div className="t-cap mt-4">Chaque appareil a un petit retard de son. On le mesure une fois pour juger tes frappes au plus juste.</div>
        <div className="row gap-8 mt-8 wrap">
          <Button
            variant="pill"
            onClick={() => void navigate(`/calibration?suite=${encodeURIComponent(location.pathname + location.search)}`)}
          >
            Régler le son
          </Button>
          <Button variant="ghost" onClick={onSkip}>
            Plus tard
          </Button>
        </div>
      </div>
    </div>
  );
}
