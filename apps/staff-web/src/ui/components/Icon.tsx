import type { CSSProperties } from "react";

/**
 * Icônes et illustrations du sprite `public/sprite.svg`, extrait des
 * maquettes web par `npm run sprite`. Fichier statique : aucune injection
 * de balisage.
 */
export type IconName =
  | "home" | "book" | "headphones" | "users" | "search" | "chev" | "back" | "close" | "play" | "replay" | "star"
  | "bell" | "share" | "plus-sq" | "mic" | "lock" | "flame" | "qr" | "check" | "speaker" | "clock" | "crown" | "hash"
  | "sun" | "moon" | "heart" | "cloud" | "fish" | "leaf" | "music" | "gift" | "grid" | "layers" | "clipboard" | "bolt"
  | "check-sq" | "chart" | "gear" | "route" | "edit" | "trash" | "grip" | "eye" | "upload" | "download" | "shield"
  | "flag" | "filter" | "calendar" | "copy" | "pause" | "skip" | "stop" | "expand" | "plus" | "dots" | "mail"
  | "history" | "printer" | "folder" | "key" | "user-plus" | "shuffle" | "megaphone" | "file" | "sliders" | "logout"
  | "image" | "video" | "text" | "up" | "down" | "alert" | "info" | "fermata";

export type IllustrationName =
  | "ill-guitar" | "ill-violin" | "ill-bow" | "ill-clarinet" | "ill-recorder" | "ill-conga" | "ill-piano" | "ill-staff"
  | "mascot" | "n-q" | "n-h" | "n-8" | "n-3" | "n-w" | "n-8d";

const SPRITE = `${import.meta.env.BASE_URL}sprite.svg`;

type IconSize = 11 | 12 | 14 | 16 | 18 | 19 | 22 | 30;

interface IconProps {
  name: IconName;
  size?: IconSize;
  className?: string;
  style?: CSSProperties;
  /** Libellé pour les lecteurs d'écran ; sinon l'icône est décorative. */
  label?: string;
}

export function Icon({ name, size = 22, className = "", style, label }: IconProps) {
  return (
    <svg
      className={`icon ${size === 22 ? "" : `s${String(size)}`} ${className}`.trim()}
      style={style}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      focusable="false"
    >
      <use href={`${SPRITE}#i-${name}`} />
    </svg>
  );
}

interface IllustrationProps {
  name: IllustrationName;
  width: number | string;
  height: number | string;
  className?: string;
  style?: CSSProperties;
  label?: string;
}

export function Illustration({ name, width, height, className = "ill", style, label }: IllustrationProps) {
  return (
    <svg
      className={className}
      style={{ width, height, ...style }}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      focusable="false"
    >
      <use href={`${SPRITE}#${name}`} />
    </svg>
  );
}

/** Proportions des illustrations d'instruments (largeur / hauteur). */
const RATIO: Record<string, number> = {
  piano: 160 / 96,
  recorder: 40 / 260,
  violin: 120 / 280,
  conga: 120 / 170,
  guitar: 120 / 260,
  clarinet: 60 / 300,
  mascot: 120 / 140,
  staff: 160 / 110,
};

/** Illustration d'instrument dans une arche pastel (cartes de classe, instruments). */
export function Arch({
  illustration,
  tone,
  width = 64,
  height = 76,
  fill = 0.8,
}: {
  illustration: string;
  tone: string;
  width?: number;
  height?: number;
  fill?: number;
}) {
  const ratio = RATIO[illustration] ?? 1;
  const maxW = width * fill;
  const maxH = height * fill;
  const w = Math.min(maxW, maxH * ratio);
  const h = w / ratio;
  const name = (illustration === "mascot" ? "mascot" : `ill-${illustration}`) as IllustrationName;
  return (
    <span className={`arch a-${tone}`} style={{ width, height, display: "grid", placeItems: "center", flex: "none", borderRadius: "999px 999px 14px 14px" }}>
      <Illustration name={name} width={w} height={h} style={{ color: illustration === "conga" ? "var(--wood-500)" : "var(--teal-700)" }} />
    </span>
  );
}
