import type { ReactNode } from "react";
import { seriesStars } from "@musikids/music-core/exercises/scoring";
import { useSession } from "../../services/session/sessionStore";
import { Button } from "../../ui/components/Button";
import { Icon, Mascot } from "../../ui/components/Icon";

/** Message toujours positif, même pour un score faible. */
function cheer(ratio: number): string {
  if (ratio >= 0.9) return "Bravo";
  if (ratio >= 0.7) return "Très bien";
  if (ratio >= 0.4) return "Bien joué";
  return "Continue";
}

/** 4.2 Fin de série : étoiles, score, refaire ses erreurs. */
export function SeriesResult({
  ratio,
  score,
  scoreLabel = "bonnes réponses",
  message,
  extra,
  onRetryMistakes,
  mistakes = 0,
  onContinue,
  continueLabel = "Continuer",
  children,
}: {
  ratio: number;
  score: string;
  scoreLabel?: string;
  message: string;
  extra?: { value: string; label: string };
  onRetryMistakes?: () => void;
  mistakes?: number;
  onContinue: () => void;
  continueLabel?: string;
  children?: ReactNode;
}) {
  const firstName = useSession((s) => s.profile?.firstName);
  const stars = seriesStars(ratio);

  return (
    <main id="main" className="exercise bg-mint-top">
      <div className="content center">
        <div className="row gap-8 mt-32" style={{ justifyContent: "center", alignItems: "flex-end" }} role="img" aria-label={`${stars} étoile${stars > 1 ? "s" : ""} sur 3`}>
          {[56, 76, 56].map((size, i) => (
            <Icon key={i} name="star" style={{ width: size, height: size, color: i < stars ? "var(--star)" : "var(--ink-100)" }} />
          ))}
        </div>
        <Mascot size={130} className="mt-16" />
        <h1 className="t-display mt-16">
          {cheer(ratio)}
          {firstName ? ` ${firstName}` : ""} !
        </h1>
        <p className="t-body muted mt-8">{message}</p>
        <div className="row gap-12 mt-24">
          <div className="tile a-mint grow center">
            <div className="t-h1">{score}</div>
            <div className="t-cap muted">{scoreLabel}</div>
          </div>
          {extra && (
            <div className="tile a-sand grow center">
              <div className="t-h1">{extra.value}</div>
              <div className="t-cap muted">{extra.label}</div>
            </div>
          )}
        </div>
        {children}
        <div className="actions stretch">
          {onRetryMistakes && mistakes > 0 && (
            <Button variant="outline" block onClick={onRetryMistakes}>
              Refaire {mistakes > 1 ? `mes ${mistakes} erreurs` : "mon erreur"}
            </Button>
          )}
          <Button block onClick={onContinue}>
            {continueLabel}
          </Button>
        </div>
      </div>
    </main>
  );
}
