import { useEffect, useMemo, useRef, useState } from "react";
import type { TableLine } from "../music/rhythmTable";
import { layoutRhythm, minRhythmWidth, type RhythmGlyph, type RhythmSystem } from "../notation/rhythmLayout";
import { HEAD_RX } from "../notation/scoreLayout";
import { Flags, RestGlyph } from "./ScoreView";

/**
 * Ligne de rythme gravée en SVG, sans portée : hampes vers le haut pour la
 * main droite (ou la seule voix), vers le bas pour la main gauche.
 */
interface RhythmStaffProps {
  line: TableLine;
  label: string;
  /** Position de lecture en noires (pendant l'écoute). */
  position?: number | null;
  /** Couleur des notes corrigées, par « voix:rang ». */
  colors?: ReadonlyMap<string, string> | undefined;
}

const INK = "var(--ink-900)";
const MAX_SPACING = 11;
/** Sous cet interligne, une ligne de deux mesures passe sur deux rangs. */
const WRAP_SPACING = 8;
const FALLBACK_WIDTH = 320;

export function RhythmStaff({ line, label, position = null, colors }: RhythmStaffProps) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);

  useEffect(() => {
    const element = box.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { sp, layout } = useMemo(() => {
    const available = (measures: number) => width / (minRhythmWidth(line, measures) + 0.4);
    const whole = available(line.measures);
    const spacing = Math.min(MAX_SPACING, whole >= WRAP_SPACING ? whole : available(1));
    return { sp: spacing, layout: layoutRhythm(line, width / spacing - 0.4) };
  }, [line, width]);

  const current = line.voices.map((events) => (position === null ? -1 : events.findIndex((e) => position >= e.at && position < e.at + e.beats)));

  return (
    <div ref={box} className="score-view">
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} width={layout.width * sp} height={layout.height * sp} role="img" aria-label={label} style={{ display: "block", margin: "0 auto" }}>
        {layout.systems.map((system, i) => (
          <g key={i} transform={`translate(0 ${system.y})`}>
            <System system={system} line={line} current={current} colors={colors} />
          </g>
        ))}
      </svg>
    </div>
  );
}

function System({ system, line, current, colors }: { system: RhythmSystem; line: TableLine; current: readonly number[]; colors: ReadonlyMap<string, string> | undefined }) {
  const two = line.voices.length > 1;
  const low = two ? 4.2 : 0.7;
  return (
    <>
      {system.showMeter && (
        <g fill={INK} fontFamily="Georgia, serif" fontWeight={700} fontSize={2.5} textAnchor="middle">
          <text x={1.4} y={two ? 0.4 : -1.3}>
            {line.meter.beats}
          </text>
          <text x={1.4} y={two ? 2.3 : 0.6}>
            {line.meter.unit}
          </text>
        </g>
      )}
      {system.bars.map((bar, i) => (
        <g key={i} stroke={INK}>
          <line x1={bar.x} x2={bar.x} y1={-3.2} y2={low} strokeWidth={bar.final ? 0.35 : 0.14} />
          {bar.final && <line x1={bar.x - 0.5} x2={bar.x - 0.5} y1={-3.2} y2={low} strokeWidth={0.12} />}
        </g>
      ))}
      {system.beams.map((b, i) => (
        <rect key={i} x={b.x1 - 0.07} y={b.y1 - 0.25} width={b.x2 - b.x1 + 0.14} height={0.5} fill={INK} />
      ))}
      {system.ties.map((t, i) => {
        const bend = t.up ? -1 : 1;
        const mid = (t.x1 + t.x2) / 2;
        return <path key={i} d={`M${t.x1} ${t.y}Q${mid} ${t.y + bend * 1.1} ${t.x2} ${t.y}Q${mid} ${t.y + bend * 0.8} ${t.x1} ${t.y}Z`} fill={INK} stroke={INK} strokeWidth={0.06} />;
      })}
      {system.tuplets.map((t, i) => {
        const mid = (t.x1 + t.x2) / 2;
        return (
          <g key={i}>
            {t.bracket && (
              <path d={`M${t.x1} ${t.y + 0.1}V${t.y - 0.5}H${mid - 0.7}M${mid + 0.7} ${t.y - 0.5}H${t.x2}V${t.y + 0.1}`} fill="none" stroke={INK} strokeWidth={0.12} />
            )}
            <text x={mid} y={t.y} fontSize={1.5} fontStyle="italic" fontWeight={700} textAnchor="middle" fill={INK}>
              {t.count}
            </text>
          </g>
        );
      })}
      {system.glyphs.map((g) => (
        <Glyph key={`${g.voice}:${g.index}`} glyph={g} color={colors?.get(`${g.voice}:${g.index}`) ?? INK} active={current[g.voice] === g.index} />
      ))}
    </>
  );
}

function Glyph({ glyph, color, active }: { glyph: RhythmGlyph; color: string; active: boolean }) {
  const { x, y, type, stem } = glyph;
  const hollow = type === "whole" || type === "half";
  return (
    <g data-note={`${glyph.voice}:${glyph.index}`}>
      {active && <circle cx={x} cy={glyph.rest ? -0.9 : y} r={1.25} fill="var(--teal-500)" opacity={0.4} />}
      {glyph.rest ? (
        // Dessiné pour une portée (milieu à 2) : ramené au-dessus de la ligne des têtes.
        <g transform="translate(0 -2.9)">
          <RestGlyph x={x} type={type} />
        </g>
      ) : hollow ? (
        <ellipse cx={x} cy={y} rx={HEAD_RX - (type === "half" ? 0.1 : 0)} ry={0.36} transform={`rotate(${type === "half" ? -24 : 0} ${x} ${y})`} fill="none" stroke={color} strokeWidth={0.22} />
      ) : (
        <ellipse cx={x} cy={y} rx={HEAD_RX} ry={0.46} transform={`rotate(-20 ${x} ${y})`} fill={color} />
      )}
      {stem && (
        <>
          <line x1={stem.x} x2={stem.x} y1={y + (stem.up ? -0.15 : 0.15)} y2={stem.endY} stroke={color} strokeWidth={0.14} />
          <Flags x={stem.x} y={stem.endY} up={stem.up} count={glyph.flags} color={color} />
        </>
      )}
      {Array.from({ length: glyph.dots }, (_, i) => (
        <circle key={i} cx={x + 1.05 + i * 0.5} cy={glyph.rest ? -1.4 : y + (glyph.voice ? 0.25 : -0.1)} r={0.2} fill={color} />
      ))}
    </g>
  );
}
