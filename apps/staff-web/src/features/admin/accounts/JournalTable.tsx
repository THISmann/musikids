import { useState } from "react";
import type { JournalEntry } from "../../../services/api/contracts/admin";
import { Avatar } from "../../../ui/components/primitives";
import { fmt } from "../../../ui/format";

const DAY = 86_400_000;

/** Heure si c'est aujourd'hui, « Hier », sinon la date. */
function when(at: number, now: number): string {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  if (at >= startOfToday) return fmt.time(at);
  if (at >= startOfToday - DAY) return "Hier";
  return fmt.dayMonth(at);
}

export function JournalTable({ entries, compact = false }: { entries: readonly JournalEntry[]; compact?: boolean }) {
  const [now] = useState(() => Date.now());
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th>Quand</th>
            <th>Qui</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td className="t12 muted nw">{compact ? when(e.at, now) : fmt.dateTime(e.at)}</td>
              <td>
                {compact ? (
                  <span title={e.author}>
                    <Avatar name={e.author} tone={e.tone} size={26} />
                  </span>
                ) : (
                  <span className="row gap-8 t12">
                    <Avatar name={e.author} tone={e.tone} size={26} />
                    {e.author}
                  </span>
                )}
              </td>
              <td className="t12">
                {e.action} · {e.target}
              </td>
            </tr>
          ))}
          {entries.length === 0 && (
            <tr>
              <td colSpan={3} className="muted center">
                Aucune entrée.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
