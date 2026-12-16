import type { CSSProperties } from "react";

/**
 * Icônes et illustrations du sprite `public/sprite.svg` (extrait des
 * maquettes). Le sprite est un fichier statique servi par l'app, sans
 * injection de HTML.
 */
export type IconName =
  | "home" | "book" | "headphones" | "users" | "search" | "chev" | "back" | "close" | "play" | "replay"
  | "star" | "bell" | "share" | "plus-sq" | "mic" | "lock" | "flame" | "qr" | "check" | "speaker" | "clock"
  | "crown" | "hash" | "sun" | "moon" | "heart" | "cloud" | "fish" | "leaf" | "music" | "gift";

export type IllustrationName =
  | "ill-guitar" | "ill-violin" | "ill-bow" | "ill-clarinet" | "ill-recorder" | "ill-conga" | "ill-piano" | "ill-staff"
  | "mascot" | "n-q" | "n-h" | "n-8" | "n-3" | "n-w" | "n-8d";

const SPRITE = `${import.meta.env.BASE_URL}sprite.svg`;

interface IconProps {
  name: IconName;
  size?: "sm" | "md" | "lg";
  className?: string;
  style?: CSSProperties;
  /** Libellé pour les lecteurs d'écran ; sinon l'icône est décorative. */
  label?: string;
}

export function Icon({ name, size = "md", className = "", style, label }: IconProps) {
  const sizeClass = size === "md" ? "" : size;
  return (
    <svg
      className={`icon ${sizeClass} ${className}`.trim()}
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

/** Mascotte « Do », une croche souriante. */
export function Mascot({
  size = 100,
  className = "",
  label,
  onDark = false,
}: {
  size?: number;
  className?: string;
  label?: string;
  /** Version claire pour les fonds verts (quiz en direct). */
  onDark?: boolean;
}) {
  return (
    <Illustration
      name="mascot"
      width={size * 0.87}
      height={size}
      className={`ill mx-auto ${className}`}
      style={{ color: onDark ? "var(--mint-300)" : "var(--teal-600)" }}
      {...(label ? { label } : {})}
    />
  );
}
