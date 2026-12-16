import { parseNote } from "@musikids/music-core/music/notes";
import { Staff } from "@musikids/music-core/react/Staff";
import type { LiveQuestion } from "../../../services/api/contracts/quiz";
import { audio } from "../../../services/audio/audio";
import { Icon, Illustration } from "../../../ui/components/Icon";

/** Disque de temps restant (conic-gradient piloté par le CSSOM). */
export function TimerDisc({ remaining, total, size = 110, dark = false }: { remaining: number; total: number; size?: number; dark?: boolean }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
  const seconds = Math.ceil(remaining / 1000);
  const fill = dark ? "#A8DDD6" : "var(--teal-600)";
  const rest = dark ? "rgba(255,255,255,.12)" : "var(--ink-100)";
  const inner = Math.round(size * 0.8);
  return (
    <div className="timer-disc" style={{ width: size, height: size, background: `conic-gradient(${fill} 0 ${String(pct)}%, ${rest} ${String(pct)}% 100%)` }} role="timer" aria-label={`${String(seconds)} secondes restantes`}>
      <div style={{ width: inner, height: inner, background: dark ? "var(--teal-900)" : "#fff" }}>
        <div>
          <b className="fw6" style={{ fontSize: Math.round(size * 0.27) }}>
            {seconds}
          </b>
          {!dark && <div className="t11 muted">secondes</div>}
        </div>
      </div>
    </div>
  );
}

/** Support visuel d'une question : figure de note, portée ou bouton d'écoute. */
export function QuestionMedia({ question, dark = false, big = false }: { question: LiveQuestion; dark?: boolean; big?: boolean }) {
  if (question.figure) {
    return <Illustration name={question.figure} width={big ? 80 : 40} height={big ? 180 : 90} style={{ color: dark ? "#fff" : "var(--ink-900)" }} label="Figure de note" />;
  }
  if (question.staff) {
    const notes = question.staff.notes.map((n) => ({ note: parseNote(n) }));
    return (
      <div className="staff-box" style={{ width: big ? 360 : 200 }}>
        <Staff clef={question.staff.clef} notes={notes} label="Note à lire sur la portée" />
      </div>
    );
  }
  if (question.audio) {
    const groups = question.audio;
    return (
      <button type="button" className={dark ? "pad-play" : "wbtn soft"} onClick={() => void audio.playGroups(groups, question.kind === "clapback" ? 450 : 800)} aria-label="Jouer le son">
        <Icon name="play" size={dark ? 30 : 16} />
        {!dark && "Jouer le son"}
      </button>
    );
  }
  return null;
}
