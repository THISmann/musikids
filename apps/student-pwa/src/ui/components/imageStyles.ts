import type { SecretImage } from "../../services/api/contracts";

/** Couleurs d'arche associées à chaque image (cf. maquettes 1.6, 2.1, 2.6). */
export const IMAGE_STYLE: Record<SecretImage, { bg: string; label: string }> = {
  sun: { bg: "a-sand", label: "Soleil" },
  moon: { bg: "a-lilac", label: "Lune" },
  heart: { bg: "a-pink", label: "Cœur" },
  leaf: { bg: "a-mint", label: "Feuille" },
  fish: { bg: "a-peach", label: "Poisson" },
  cloud: { bg: "a-grey", label: "Nuage" },
  music: { bg: "a-mint", label: "Note de musique" },
  star: { bg: "a-sand", label: "Étoile" },
  gift: { bg: "a-pink", label: "Cadeau" },
};
