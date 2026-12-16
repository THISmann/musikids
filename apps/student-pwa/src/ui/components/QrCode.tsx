import { useMemo } from "react";
import { encode } from "uqr";

/**
 * QR code du code élève, dessiné en SVG à partir de la matrice (aucune
 * chaîne SVG injectée). Il ne contient que le code élève, jamais les
 * images secrètes : le professeur le scanne pour ajouter l'enfant.
 */
export function QrCode({ value, size = 84, label }: { value: string; size?: number; label: string }) {
  const { path, dim } = useMemo(() => {
    const qr = encode(value, { ecc: "M", border: 1 });
    let d = "";
    qr.data.forEach((row, y) =>
      row.forEach((on, x) => {
        if (on) d += `M${x} ${y}h1v1h-1z`;
      }),
    );
    return { path: d, dim: qr.size };
  }, [value]);

  return (
    <svg viewBox={`0 0 ${dim} ${dim}`} width={size} height={size} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={dim} height={dim} fill="#fff" />
      <path d={path} fill="var(--ink-900)" />
    </svg>
  );
}
