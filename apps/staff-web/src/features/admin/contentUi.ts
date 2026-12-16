import type { ModuleKey } from "../../services/api/contracts/admin";
import type { ContentStatus } from "../../services/api/contracts/catalog";
import type { TagTone } from "../../ui/components/primitives";

/** Modules d'apprentissage : chacun a ses feuilles de route et son illustration. */
export const MODULES: { key: ModuleKey; label: string; ill: string; tone: string }[] = [
  { key: "solfege", label: "Solfège", ill: "staff", tone: "mint" },
  { key: "piano", label: "Piano", ill: "piano", tone: "peach" },
  { key: "guitare", label: "Guitare", ill: "guitar", tone: "pink" },
  { key: "clarinette", label: "Clarinette", ill: "clarinet", tone: "sand" },
  { key: "violon", label: "Violon", ill: "violin", tone: "lilac" },
  { key: "flute", label: "Flûte à bec", ill: "recorder", tone: "mint" },
];

/** Étiquette affichée pour le statut d'un contenu (feuille de route, banque, exercice…). */
export const STATUS_TAG: Record<ContentStatus, { label: string; tone: TagTone }> = {
  published: { label: "Publié", tone: "ok" },
  draft: { label: "Brouillon", tone: "warn" },
  review: { label: "À relire", tone: "info" },
  archived: { label: "Archivé", tone: "grey" },
};
