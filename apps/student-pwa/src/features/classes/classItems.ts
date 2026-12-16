import type { ClassItem } from "../../services/api/contracts";
import type { IconName } from "../../ui/components/Icon";

/** Icône et couleur de chaque forme d'exercice donnée par le professeur. */
export const ITEM_ICON: Record<ClassItem["kind"], { icon: IconName; bg: string; color: string }> = {
  live: { icon: "clock", bg: "a-mint", color: "var(--teal-700)" },
  homework: { icon: "music", bg: "a-pink", color: "var(--rose-600)" },
  recording: { icon: "mic", bg: "a-peach", color: "var(--wood-500)" },
  team: { icon: "users", bg: "a-lilac", color: "var(--violet-500)" },
  series: { icon: "book", bg: "a-sand", color: "var(--amber-600)" },
};

/** Écran à ouvrir pour un élément de classe (chemins internes uniquement). */
export function itemLink(item: ClassItem): string | null {
  if (item.kind === "live" || item.kind === "team") return `/direct/${encodeURIComponent(item.id)}`;
  if (item.kind === "recording") return `/devoirs/${encodeURIComponent(item.id)}/enregistrer`;
  return item.path;
}
