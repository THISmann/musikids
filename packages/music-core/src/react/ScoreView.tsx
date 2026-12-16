import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { Accidental, Score, ScoreClef } from "../notation/score";
import { HEAD_RX, layoutScore, type NoteLayout, type SystemLayout } from "../notation/scoreLayout";
import { ClefGlyph } from "./Staff";

/**
 * Partition gravée en SVG à partir du modèle lu dans un fichier MusicXML.
 * Toute la géométrie vient de `layoutScore` ; ce composant ne fait que
 * dessiner et suivre la lecture.
 */
export interface ScoreCursor {
  /** Rang de la note en cours. */
  readonly index: number;
  readonly color: string;
}

interface ScoreViewProps {
  score: Score;
  label: string;
  /** Voix en cours de lecture (une bande de couleur par voix). */
  cursors?: readonly ScoreCursor[];
  /** Couleur des notes par rang (correction). */
  colors?: ReadonlyMap<number, string> | undefined;
  /** Hauteur maximale : au-delà, la partition défile et suit la dernière voix. */
  maxHeight?: string;
}

const INK = "var(--ink-900)";
const FALLBACK_WIDTH = 340;
const NO_CURSORS: readonly ScoreCursor[] = [];

/** Interligne en pixels : un peu plus grand sur tablette et ordinateur. */
function spacingFor(width: number): number {
  if (width >= 760) return 11;
  return width >= 520 ? 10 : 8.5;
}

export function ScoreView({ score, label, cursors = NO_CURSORS, colors, maxHeight }: ScoreViewProps) {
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

  const sp = spacingFor(width);
  const layout = useMemo(() => layoutScore(score, width / sp), [score, width, sp]);

  const followed = cursors[cursors.length - 1]?.index;
  const activeSystem = followed === undefined ? -1 : layout.systems.findIndex((s) => s.notes.some((n) => n.index === followed));
  useEffect(() => {
    const element = box.current;
    const system = layout.systems[activeSystem];
    if (!element || !system || element.scrollHeight <= element.clientHeight) return;
    element.scrollTo({ top: Math.max(0, (system.y - 4) * sp), behavior: "smooth" });
  }, [activeSystem, layout, sp]);

  return (
    <div ref={box} className="score-view" tabIndex={maxHeight ? 0 : undefined} style={{ maxHeight, overflowY: maxHeight ? "auto" : undefined }}>
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} width={layout.width * sp} height={layout.height * sp} role="img" aria-label={label} style={{ display: "block" }}>
        {layout.systems.map((system, i) => (
          <g key={i} transform={`translate(0 ${system.y})`}>
            {system.notes.map((n) =>
              cursors
                .filter((c) => c.index === n.index)
                .map((c) => <rect key={`${c.color}-${n.index}`} x={n.x - 1.1} y={-1.2} width={2.2} height={6.4 + (system.lower?.offset ?? 0)} rx={0.7} fill={c.color} opacity={0.38} data-cursor={n.index} />),
            )}
            <SystemView system={system} clef={score.clef} colors={colors} />
          </g>
        ))}
      </svg>
    </div>
  );
}

const SystemView = memo(function SystemView({ system, clef, colors }: { system: SystemLayout; clef: ScoreClef; colors: ReadonlyMap<number, string> | undefined }) {
  const lower = system.lower;
  const span = lower ? lower.offset + 4 : 4;
  return (
    <>
      <StaffView width={system.width} clef={clef} keys={system.keys} times={system.times} beams={system.beams} ties={system.ties} notes={system.notes} colors={colors} />
      {lower && (
        <g transform={`translate(0 ${lower.offset})`}>
          <StaffView width={system.width} clef={lower.clef} keys={lower.keys} times={system.times} beams={lower.beams} ties={lower.ties} notes={lower.notes} colors={undefined} />
        </g>
      )}
      {lower && (
        <>
          <line x1={0} x2={0} y1={0} y2={span} stroke={INK} strokeWidth={0.18} />
          <path d={`M-0.45 0C-1.4 ${span * 0.12} -0.1 ${span * 0.38} -1.05 ${span / 2}C-0.1 ${span * 0.62} -1.4 ${span * 0.88} -0.45 ${span}`} fill="none" stroke={INK} strokeWidth={0.3} />
        </>
      )}
      {system.bars.map((bar, i) => (
        <BarLine key={i} x={bar.x} kind={bar.kind} span={span} lowerAt={lower?.offset} />
      ))}
      {system.entries.map((e) => (
        <text key={e.voice} x={e.x} y={e.y} fontSize={1.75} fontWeight={700} textAnchor="middle" fill="var(--teal-700)">
          {e.voice}
        </text>
      ))}
    </>
  );
});

function StaffView({
  width,
  clef,
  keys,
  times,
  beams,
  ties,
  notes,
  colors,
}: {
  width: number;
  clef: ScoreClef;
  keys: SystemLayout["keys"];
  times: SystemLayout["times"];
  beams: SystemLayout["beams"];
  ties: SystemLayout["ties"];
  notes: SystemLayout["notes"];
  colors: ReadonlyMap<number, string> | undefined;
}) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((line) => (
        <line key={line} x1={0} x2={width} y1={line} y2={line} stroke={INK} strokeWidth={0.11} />
      ))}
      {/* Clé dessinée par `Staff` : 1ʳᵉ ligne à 88, interligne de 13. */}
      <g transform={`translate(-0.35 0) scale(${1 / 13}) translate(0 -36)`}>
        <ClefGlyph clef={clef} />
      </g>
      {keys.map((k, i) => (
        <AccidentalGlyph key={i} x={k.x + 0.3} y={k.y} sign={k.sign} />
      ))}
      {times.map((t, i) => (
        <g key={i} fill={INK} fontFamily="Georgia, serif" fontWeight={700} fontSize={2.7} textAnchor="middle">
          <text x={t.x} y={1.93}>
            {t.beats}
          </text>
          <text x={t.x} y={3.93}>
            {t.beatType}
          </text>
        </g>
      ))}
      {beams.map((b, i) => (
        <path key={i} d={`M${b.x1} ${b.y1 - 0.25}L${b.x2} ${b.y2 - 0.25}L${b.x2} ${b.y2 + 0.25}L${b.x1} ${b.y1 + 0.25}Z`} fill={INK} />
      ))}
      {ties.map((t, i) => {
        const bend = t.up ? -1 : 1;
        const mid = (t.x1 + t.x2) / 2;
        return <path key={i} d={`M${t.x1} ${t.y}Q${mid} ${t.y + bend * 1.1} ${t.x2} ${t.y}Q${mid} ${t.y + bend * 0.8} ${t.x1} ${t.y}Z`} fill={INK} stroke={INK} strokeWidth={0.06} />;
      })}
      {notes.map((n) => (
        <NoteGlyph key={n.index} note={n} color={colors?.get(n.index) ?? INK} />
      ))}
    </>
  );
}

function BarLine({ x, kind, span, lowerAt }: { x: number; kind: SystemLayout["bars"][number]["kind"]; span: number; lowerAt: number | undefined }) {
  if (kind === "single") return <line x1={x} x2={x} y1={0} y2={span} stroke={INK} strokeWidth={0.14} />;
  const start = kind === "repeatStart";
  const dots = kind === "final" ? null : start ? x + 1.15 : x - 1.2;
  return (
    <g fill={INK}>
      <rect x={start ? x : x - 0.45} y={-0.05} width={0.45} height={span + 0.1} />
      <rect x={start ? x + 0.65 : x - 0.8} y={-0.05} width={0.13} height={span + 0.1} />
      {dots !== null &&
        [0, ...(lowerAt !== undefined ? [lowerAt] : [])].map((dy) => (
          <g key={dy}>
            <circle cx={dots} cy={dy + 1.5} r={0.22} />
            <circle cx={dots} cy={dy + 2.5} r={0.22} />
          </g>
        ))}
    </g>
  );
}

function AccidentalGlyph({ x, y, sign }: { x: number; y: number; sign: Accidental }) {
  if (sign === "sharp") {
    return <path transform={`translate(${x} ${y})`} d="M-.18-1.25V1.4M.18-1.4V1.25M-.45-.28L.45-.56M-.45.56L.45.28" fill="none" stroke={INK} strokeWidth={0.16} />;
  }
  if (sign === "flat") {
    return <path transform={`translate(${x} ${y})`} d="M-.3-1.75V.55C.1.3.5 0 .42-.35C.35-.62-.05-.6-.3-.2" fill="none" stroke={INK} strokeWidth={0.17} strokeLinejoin="round" />;
  }
  return <path transform={`translate(${x} ${y})`} d="M-.26-1.35V.6L.26.38M.26 1.35V-.6L-.26-.38" fill="none" stroke={INK} strokeWidth={0.16} />;
}

function NoteGlyph({ note, color }: { note: NoteLayout; color: string }) {
  const { x, y } = note;
  const dotY = note.step % 2 === 0 ? y - 0.5 : y;
  return (
    <g data-note={note.index}>
      {note.rest ? (
        <RestGlyph x={x} type={note.type} />
      ) : (
        <>
          {note.ledgers.map((ly) => (
            <line key={ly} x1={x - 1.1} x2={x + 1.1} y1={ly} y2={ly} stroke={INK} strokeWidth={0.13} />
          ))}
          {note.chord?.flatMap((c) => c.ledgers.map((ly) => <line key={`c${ly}`} x1={x - 1.1} x2={x + 1.1} y1={ly} y2={ly} stroke={INK} strokeWidth={0.13} />))}
          {note.accidental && <AccidentalGlyph x={x - 1.35} y={y} sign={note.accidental} />}
          <Head x={x} y={y} type={note.type} color={color} />
          {note.chord?.map((c, i) => {
            // Seconde : la tête se décale de l'autre côté de la hampe.
            const clash = [note.y, ...(note.chord ?? []).slice(0, i).map((o) => o.y)].some((o) => Math.abs(o - c.y) < 0.6);
            const hx = clash ? x + (note.stem?.up === false ? -1 : 1) * (HEAD_RX * 2 - 0.12) : x;
            return (
              <g key={i}>
                {c.accidental && <AccidentalGlyph x={x - 1.35} y={c.y} sign={c.accidental} />}
                <Head x={hx} y={c.y} type={note.type} color={color} />
              </g>
            );
          })}
          {note.stem && <StemGlyph note={note} stem={note.stem} color={color} />}
        </>
      )}
      {Array.from({ length: note.dots }, (_, i) => (
        <circle key={i} cx={x + 1.15 + i * 0.5} cy={note.rest ? 1.5 : dotY} r={0.2} fill={color} />
      ))}
      {note.triplet && (
        <text x={x} y={(note.stem?.up ? note.stem.endY : y - 0.6) - 0.35} fontSize={1.1} fontStyle="italic" textAnchor="middle" fill={INK}>
          3
        </text>
      )}
      {note.fermataY !== undefined && (
        <g transform={`translate(${x} ${note.fermataY})`}>
          <path d="M-1 0C-.95-1.25.95-1.25 1 0C.75-.8-.75-.8-1 0Z" fill={INK} stroke={INK} strokeWidth={0.08} />
          <circle cx={0} cy={-0.15} r={0.17} fill={INK} />
        </g>
      )}
    </g>
  );
}

function Head({ x, y, type, color }: { x: number; y: number; type: NoteLayout["type"]; color: string }) {
  return type === "whole" || type === "half" ? (
    <ellipse cx={x} cy={y} rx={HEAD_RX - (type === "half" ? 0.1 : 0)} ry={0.36} transform={`rotate(${type === "half" ? -24 : 0} ${x} ${y})`} fill="none" stroke={color} strokeWidth={0.22} />
  ) : (
    <ellipse cx={x} cy={y} rx={HEAD_RX} ry={0.46} transform={`rotate(-20 ${x} ${y})`} fill={color} />
  );
}

function StemGlyph({ note, stem, color }: { note: NoteLayout; stem: NonNullable<NoteLayout["stem"]>; color: string }) {
  const sx = note.x + (stem.up ? HEAD_RX - 0.06 : -HEAD_RX + 0.06);
  return (
    <>
      <line x1={sx} x2={sx} y1={(stem.fromY ?? note.y) + (stem.up ? -0.15 : 0.15)} y2={stem.endY} stroke={color} strokeWidth={0.14} />
      <Flags x={sx} y={stem.endY} up={stem.up} count={note.flags} color={color} />
    </>
  );
}

/** Crochets d'une note isolée, au bout de sa hampe. */
export function Flags({ x, y, up, count, color }: { x: number; y: number; up: boolean; count: number; color: string }) {
  const dir = up ? 1 : -1;
  return Array.from({ length: count }, (_, i) => (
    <path key={i} transform={`translate(${x} ${y + dir * i * 0.8}) scale(1 ${dir})`} d="M0 0C.1.75 1.15 1 .85 2.3C.85 1.5.3 1.15 0 1Z" fill={color} stroke={color} strokeWidth={0.06} />
  ));
}

export function RestGlyph({ x, type }: { x: number; type: NoteLayout["type"] }) {
  if (type === "whole") return <rect x={x - 0.65} y={1} width={1.3} height={0.5} fill={INK} />;
  if (type === "half") return <rect x={x - 0.65} y={1.5} width={1.3} height={0.5} fill={INK} />;
  if (type === "quarter") {
    return <path transform={`translate(${x} 2)`} d="M-.25-1.45L.4-.6C-.1-.15-.1.05.45.75C-.1.5-.45.85.05 1.45C-.8 1-.55.2.05.4L-.45-.3C.05-.7.05-.95-.25-1.45Z" fill={INK} stroke={INK} strokeWidth={0.1} strokeLinejoin="round" />;
  }
  const hooks = type === "eighth" ? 1 : type === "16th" ? 2 : 3;
  return (
    <g transform={`translate(${x} 1.5)`} stroke={INK} fill="none" strokeWidth={0.15}>
      <path d={`M.5-.35L${-0.05 - hooks * 0.1} ${0.6 + hooks}`} />
      {Array.from({ length: hooks }, (_, i) => (
        <g key={i} transform={`translate(${-i * 0.2} ${i})`}>
          <path d="M-.4-.1C-.1.25.3.1.5-.35" />
          <circle cx={-0.38} cy={-0.22} r={0.22} fill={INK} stroke="none" />
        </g>
      ))}
    </g>
  );
}
