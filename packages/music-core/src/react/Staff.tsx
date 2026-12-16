import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { Note } from "../music/notes";
import { ledgerSteps, noteAtStep, staffStep, stemUp, stepToY, yToStep, type Clef } from "../music/staff";
import { nearestSlot, slotX, staffWidth } from "../music/staffLayout";

/**
 * Portée en SVG (écrans 3.4, 4.6 à 4.9). Toute la géométrie vient du
 * moteur musical (`domain/music/staff`) ; ce composant ne fait que dessiner.
 */
const BOTTOM_Y = 88;
const SPACING = 13;
const VIEW_TOP = -12;
const VIEW_HEIGHT = 148;
const MIN_STEP = -5;
const MAX_STEP = 13;

export interface StaffNote {
  note: Note;
  color?: string;
  ghost?: boolean;
  /** Décale la tête de note dans sa colonne (comparaison dans la correction). */
  dx?: number;
}

interface StaffProps {
  clef: Clef;
  /** Une entrée par colonne ; `null` = colonne vide. */
  notes: readonly (StaffNote | null)[];
  label: string;
  /** Colonnes en pointillés pour guider la dictée. */
  guides?: boolean;
  /** Colonne sélectionnée (dictée). */
  activeSlot?: number;
  /** Rend la portée interactive : toucher ou glisser pour poser une note. */
  onPlace?: (slot: number, note: Note) => void;
  onSelectSlot?: (slot: number) => void;
  /** Colonnes non modifiables (1ʳᵉ note donnée). */
  lockedSlots?: readonly number[];
}

export function Staff({ clef, notes, label, guides = false, activeSlot, onPlace, onSelectSlot, lockedSlots = [] }: StaffProps) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const width = staffWidth(Math.max(notes.length, 1));
  const interactive = Boolean(onPlace);

  function toStaff(event: PointerEvent<SVGSVGElement>): { slot: number; step: number } | null {
    const svg = ref.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * width;
    const y = VIEW_TOP + ((event.clientY - rect.top) / rect.height) * VIEW_HEIGHT;
    const slot = nearestSlot(x);
    if (slot < 0 || slot >= notes.length) return null;
    const step = Math.max(MIN_STEP, Math.min(MAX_STEP, yToStep(y, BOTTOM_Y, SPACING)));
    return { slot, step };
  }

  function place(event: PointerEvent<SVGSVGElement>, lockSlot?: number) {
    const hit = toStaff(event);
    if (!hit || !onPlace) return;
    const slot = lockSlot ?? hit.slot;
    if (lockedSlots.includes(slot)) return;
    onSelectSlot?.(slot);
    onPlace(slot, noteAtStep(hit.step, clef));
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (!onPlace || activeSlot === undefined) return;
    const current = notes[activeSlot]?.note;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      if (lockedSlots.includes(activeSlot)) return;
      const step = current ? staffStep(current, clef) : 4;
      const next = Math.max(MIN_STEP, Math.min(MAX_STEP, step + (event.key === "ArrowUp" ? 1 : -1)));
      onPlace(activeSlot, noteAtStep(current ? next : 4, clef));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const next = activeSlot + (event.key === "ArrowRight" ? 1 : -1);
      if (next >= 0 && next < notes.length) onSelectSlot?.(next);
    }
  }

  return (
    <svg
      ref={ref}
      viewBox={`0 ${VIEW_TOP} ${width} ${VIEW_HEIGHT}`}
      width="100%"
      role={interactive ? "application" : "img"}
      aria-label={label}
      tabIndex={interactive ? 0 : undefined}
      style={{ display: "block", overflow: "visible", touchAction: interactive ? "none" : "auto", cursor: interactive ? "pointer" : "default" }}
      onPointerDown={
        interactive
          ? (e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dragging.current = true;
              place(e);
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (e) => {
              if (dragging.current && activeSlot !== undefined) place(e, activeSlot);
            }
          : undefined
      }
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onKeyDown={interactive ? onKeyDown : undefined}
    >
      {guides &&
        notes.map((_, i) => (
          <line
            key={`g${i}`}
            x1={slotX(i)}
            x2={slotX(i)}
            y1={10}
            y2={114}
            stroke={i === activeSlot ? "var(--teal-500)" : "var(--mint-300)"}
            strokeWidth={i === activeSlot ? 2 : 1.5}
            strokeDasharray="3 4"
          />
        ))}
      {[0, 1, 2, 3, 4].map((line) => (
        <line key={line} x1={4} x2={width - 4} y1={BOTTOM_Y - line * SPACING} y2={BOTTOM_Y - line * SPACING} stroke="var(--ink-900)" strokeWidth={1.2} />
      ))}
      <line x1={width - 4} x2={width - 4} y1={36} y2={88} stroke="var(--ink-900)" strokeWidth={1.6} />
      <ClefGlyph clef={clef} />
      {notes.map((entry, i) => (entry ? <NoteHead key={i} entry={entry} x={slotX(i) + (entry.dx ?? 0)} clef={clef} /> : null))}
    </svg>
  );
}

export function ClefGlyph({ clef }: { clef: Clef }) {
  if (clef === "treble") {
    return (
      <g transform="translate(2.625 13.25) scale(0.8125) translate(0 12)">
        <path
          d="M30 104 C22 104 22 92 30 92 C38 92 36 104 30 104 M30 98 L30 10 C30 2 42 4 40 16 C38 30 14 40 14 62 C14 80 44 82 44 64 C44 50 26 50 26 62"
          fill="none"
          stroke="var(--ink-900)"
          strokeWidth={3.4}
          strokeLinecap="round"
        />
      </g>
    );
  }
  return (
    <g transform="translate(12 36) scale(13)">
      <path d="M0.45 1 C0.35 0.05 2 -0.25 2.15 1.05 C2.3 2.4 1.15 3.35 0.05 3.95" fill="none" stroke="var(--ink-900)" strokeWidth={0.28} strokeLinecap="round" />
      <circle cx={0.45} cy={1} r={0.36} fill="var(--ink-900)" />
      <circle cx={2.65} cy={0.5} r={0.17} fill="var(--ink-900)" />
      <circle cx={2.65} cy={1.5} r={0.17} fill="var(--ink-900)" />
    </g>
  );
}

function NoteHead({ entry, x, clef }: { entry: StaffNote; x: number; clef: Clef }) {
  const step = staffStep(entry.note, clef);
  const y = stepToY(step, BOTTOM_Y, SPACING);
  const color = entry.color ?? "var(--ink-900)";
  const up = stemUp(step);
  return (
    <g opacity={entry.ghost ? 0.45 : 1}>
      {ledgerSteps(step).map((s) => (
        <line key={s} x1={x - 13.58} x2={x + 13.58} y1={stepToY(s, BOTTOM_Y, SPACING)} y2={stepToY(s, BOTTOM_Y, SPACING)} stroke="var(--ink-900)" strokeWidth={1.2} />
      ))}
      <ellipse cx={x} cy={y} rx={8.58} ry={6.24} transform={`rotate(-20 ${x} ${y})`} fill={color} />
      <rect x={up ? x + 6.722 : x - 8.522} y={up ? y - 44.2 : y} width={1.8} height={44.2} fill={color} />
    </g>
  );
}
