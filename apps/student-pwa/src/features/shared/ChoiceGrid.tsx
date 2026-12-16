import type { QuizChoice } from "@musikids/music-core/exercises/stepQuiz";
import { FigureView } from "../../ui/components/Figure";

/**
 * Grille de réponses (groupe radio). Après validation, la bonne réponse
 * passe en vert et la mauvaise en rouge, avec un texte pour les lecteurs
 * d'écran (la couleur seule ne suffit pas).
 */
export function ChoiceGrid({
  label,
  choices,
  selected,
  onSelect,
  answerId,
  revealed,
}: {
  label: string;
  choices: readonly QuizChoice[];
  selected: string | null;
  onSelect: (id: string) => void;
  answerId: string;
  revealed: boolean;
}) {
  const figures = choices.some((c) => c.figure);
  return (
    <div className={choices.length > 4 ? "grid-3" : "grid-2"} role="radiogroup" aria-label={label}>
      {choices.map((choice) => {
        const correct = revealed && choice.id === answerId;
        const wrong = revealed && choice.id === selected && choice.id !== answerId;
        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={selected === choice.id}
            disabled={revealed}
            className={`answer${figures ? " figure" : ""}${correct ? " correct" : ""}${wrong ? " wrong" : ""}`}
            style={figures ? { minHeight: 118 } : undefined}
            onClick={() => onSelect(choice.id)}
          >
            {choice.figure ? <FigureView figure={choice.figure} /> : choice.label}
            {correct && <span className="visually-hidden"> : bonne réponse</span>}
            {wrong && <span className="visually-hidden"> : ta réponse, incorrecte</span>}
          </button>
        );
      })}
    </div>
  );
}
