import type { CSSProperties } from "react";
import type { ArchColor, WorkshopTheme } from "../../services/api/contracts";
import { Icon, Illustration } from "../../ui/components/Icon";

/**
 * Arche pastel + instrument en aplat (règle du design system : l'instrument
 * peut dépasser du haut de l'arche). Positions reprises des maquettes 3.2
 * et 3.8, exprimées en pourcentage pour suivre la taille de l'arche.
 */
type Art = WorkshopTheme["illustration"];

const PLACEMENT: Record<Art, { w: number; h: number; bottom?: number; rotate?: number; wood?: boolean }> = {
  "ill-staff": { w: 66, h: 58 },
  "ill-piano": { w: 63, h: 46 },
  "ill-guitar": { w: 42, h: 117, bottom: 6 },
  "ill-clarinet": { w: 21, h: 121, bottom: 6, rotate: 28 },
  "ill-violin": { w: 39, h: 112, bottom: 6, rotate: -18 },
  "ill-recorder": { w: 18, h: 117, bottom: 6, rotate: 24 },
  "ill-conga": { w: 52, h: 94, bottom: 6, wood: true },
  "i-headphones": { w: 34, h: 44 },
  dictation: { w: 70, h: 50 },
};

export function ArchArt({ art, color, height = 96, style }: { art: Art; color: ArchColor; height?: number; style?: CSSProperties }) {
  const p = PLACEMENT[art];
  const position: CSSProperties =
    p.bottom !== undefined
      ? { position: "absolute", left: "50%", bottom: `${p.bottom}%`, transform: `translateX(-50%) rotate(${p.rotate ?? 0}deg)` }
      : { position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" };

  return (
    <div className={`arch a-${color}`} style={{ width: (height * 124) / 96, height, ...style }} aria-hidden="true">
      {art === "i-headphones" ? (
        <span style={{ ...position, color: "var(--violet-500)" }}>
          <Icon name="headphones" style={{ width: height * 0.44, height: height * 0.44 }} />
        </span>
      ) : art === "dictation" ? (
        <span className="row gap-8" style={{ ...position, color: "var(--teal-700)" }}>
          <Icon name="headphones" style={{ width: height * 0.36, height: height * 0.36 }} />
          <Illustration name="ill-staff" width={height * 0.54} height={height * 0.48} />
        </span>
      ) : (
        <Illustration
          name={art}
          width={`${p.w}%`}
          height={`${p.h}%`}
          className={`ill${p.wood ? " wood" : ""}`}
          style={position}
        />
      )}
    </div>
  );
}
