import { useMemo, useState, type ReactNode } from "react";
import { DICTATION_LEVELS, dictationLevel, generateMelody } from "@musikids/music-core/exercises/dictation";
import { generateEarQuestion } from "@musikids/music-core/exercises/earTraining";
import { generateNamingQuestion, NAMING_LEVELS, namingHint, namingLevel, type NamingLevel } from "@musikids/music-core/exercises/noteNaming";
import { midiNumber, noteName, type Note } from "@musikids/music-core/music/notes";
import { createRng, randomSeed } from "@musikids/music-core/music/random";
import { findLine, mainVoice } from "@musikids/music-core/music/rhythmTable";
import { RhythmStaff } from "@musikids/music-core/react/RhythmStaff";
import { Staff } from "@musikids/music-core/react/Staff";
import type { PreviewSpec } from "../../services/api/contracts/catalog";
import { audio } from "../../services/audio/audio";
import { Icon, Illustration } from "./Icon";

function safeNaming(id: string): NamingLevel {
  try {
    return namingLevel(id);
  } catch {
    return NAMING_LEVELS.find((l) => l.id.startsWith(id.split("-")[0] ?? "")) ?? (NAMING_LEVELS[0] as NamingLevel);
  }
}

/**
 * Simulateur de téléphone : montre à l'enseignant ou à l'administrateur
 * ce que verra l'élève (exemple généré, réponse simulée).
 */
export function PhonePreview({ spec, title, badge }: { spec: PreviewSpec; title?: string; badge?: ReactNode }) {
  const [seed, setSeed] = useState(() => randomSeed());

  const body = useMemo(() => {
    const rng = createRng(seed);
    switch (spec.kind) {
      case "naming": {
        const level = safeNaming(spec.levelId);
        const notes = generateNamingQuestion(rng, level, Math.min(spec.count, 6));
        const wrongIndex = Math.min(2, notes.length - 1);
        return { kind: "naming" as const, level, notes, wrongIndex };
      }
      case "ear":
        return { kind: "ear" as const, q: generateEarQuestion(rng, spec.game, "latin") };
      case "rhythm": {
        const line = findLine(spec.lineId) ?? findLine("1-4");
        return { kind: "rhythm" as const, line, events: line ? mainVoice(line) : [] };
      }
      case "dictation": {
        const level = DICTATION_LEVELS.some((l) => l.id === spec.levelId) ? dictationLevel(spec.levelId) : (DICTATION_LEVELS[0] ?? dictationLevel("d1"));
        return { kind: "dictation" as const, melody: generateMelody(rng, level) };
      }
      default:
        return { kind: "none" as const };
    }
  }, [spec, seed]);

  async function play() {
    if (body.kind === "naming") await audio.playGroups(body.notes.map((n) => [midiNumber(n)]), 600);
    else if (body.kind === "ear") await audio.playGroups(body.q.sequence, 800);
    else if (body.kind === "dictation") await audio.playGroups(body.melody.map((n) => [midiNumber(n)]), 650);
    else if (body.kind === "rhythm") {
      await audio.unlock();
      let t = audio.nowMs() + 80;
      for (const e of body.events) {
        if (e.kind === "note") audio.playClick(t, false, 800);
        t += e.beats * 500;
      }
    }
  }

  return (
    <div className="sim">
      <div className="row between w-full">
        <b className="fw5 t13">{title ?? "Aperçu élève"}</b>
        {badge}
      </div>
      <div className="phone" aria-label="Aperçu de l'écran élève" role="group">
        <div className="ph-top">
          <i />
        </div>
        <div className="ph-body">
          {body.kind === "naming" && (
            <>
              <div className="row gap-8">
                <Icon name="close" size={14} />
                <span className="bar fluid">
                  <i style={{ width: "70%" }} />
                </span>
                <span className="t11 muted">7/10</span>
              </div>
              <b className="t14">
                {body.notes.length - 1} notes justes sur {body.notes.length}
              </b>
              <div className="wcard" style={{ padding: "6px 4px" }}>
                <Staff
                  clef={body.level.clef}
                  label={`Portée en clé de ${body.level.clef === "bass" ? "fa" : "sol"}`}
                  notes={body.notes.map((n, i) => ({ note: n, color: i === body.wrongIndex ? "var(--error)" : "var(--success)" }))}
                />
                <div className="row gap-4" style={{ justifyContent: "space-around", paddingLeft: 30 }}>
                  {body.notes.map((n, i) => (
                    <NameBox key={i} n={n} wrong={i === body.wrongIndex} />
                  ))}
                </div>
              </div>
              <div className="note sand t11" style={{ padding: "8px 10px", fontSize: 10.5 }}>
                <Icon name="star" size={14} />
                <span>{namingHint(body.level.clef, body.notes[body.wrongIndex] ?? body.notes[0] ?? { degree: 0, octave: 4 })}</span>
              </div>
            </>
          )}
          {body.kind === "ear" && (
            <>
              <b className="t14">{body.q.prompt}</b>
              <button type="button" className="wbtn soft" onClick={() => void play()}>
                <Icon name="play" size={16} />
                Écouter
              </button>
              <div className="col gap-8">
                {body.q.choices.map((c) => (
                  <span key={c.id} className="wbtn" style={{ justifyContent: "flex-start", background: c.id === body.q.answerId ? "#e3f4ec" : "#fff", borderColor: c.id === body.q.answerId ? "var(--success)" : undefined }}>
                    {c.label}
                  </span>
                ))}
              </div>
              <span className="t11 muted">{body.q.feedback}</span>
            </>
          )}
          {body.kind === "rhythm" && (
            <>
              <b className="t14">Frappe le rythme</b>
              <div className="wcard" style={{ padding: 8 }}>{body.line && <RhythmStaff line={body.line} label="Rythme à frapper" />}</div>
              <div className="lane" style={{ height: 40 }} />
              <span className="wbtn pri" style={{ height: 64, borderRadius: 18 }}>
                Tape ici
              </span>
            </>
          )}
          {body.kind === "dictation" && (
            <>
              <b className="t14">Écris la mélodie</b>
              <div className="wcard" style={{ padding: "6px 4px" }}>
                <Staff clef="treble" guides activeSlot={1} label="Portée de dictée" notes={body.melody.map((n, i) => (i === 0 ? { note: n } : i === 1 ? { note: n, ghost: true } : null))} />
              </div>
              <span className="t11 muted">La première note est donnée. 3 écoutes.</span>
            </>
          )}
          {body.kind === "none" && (
            <div className="col gap-8 center" style={{ alignItems: "center", marginTop: 40 }}>
              <Illustration name="mascot" width={70} height={82} />
              <span className="t12 muted">Aperçu disponible dans l'application</span>
            </div>
          )}
          <span className="wbtn pri" style={{ marginTop: "auto" }}>
            Continuer
          </span>
        </div>
      </div>
      <div className="row gap-8">
        <button type="button" className="wbtn sm" onClick={() => setSeed(randomSeed())} disabled={body.kind === "none"}>
          <Icon name="replay" size={16} />
          Autre exemple
        </button>
        <button type="button" className="ibtn" style={{ background: "var(--mint-200)", color: "var(--teal-700)" }} onClick={() => void play()} aria-label="Écouter l'exemple" disabled={body.kind === "none"}>
          <Icon name="play" size={16} />
        </button>
      </div>
    </div>
  );
}

function NameBox({ n, wrong }: { n: Note; wrong: boolean }) {
  const name = noteName(n, "latin").replace(/\d+$/, "");
  const shown = wrong ? noteName({ degree: ((n.degree + 1) % 7) as Note["degree"], octave: n.octave }, "latin").replace(/\d+$/, "") : name;
  return (
    <div className="col" style={{ alignItems: "center", gap: 2 }}>
      <span
        className="t12 fw5"
        style={{
          width: 38,
          height: 30,
          borderRadius: 9,
          display: "grid",
          placeItems: "center",
          border: `1.5px solid ${wrong ? "var(--error)" : "var(--success)"}`,
          background: wrong ? "#fdecec" : "#e3f4ec",
          color: wrong ? "var(--error)" : "var(--success)",
        }}
      >
        {wrong ? <s>{shown}</s> : shown}
      </span>
      {wrong && (
        <span className="fw6" style={{ fontSize: 10, color: "var(--success)" }}>
          → {name}
        </span>
      )}
    </div>
  );
}
