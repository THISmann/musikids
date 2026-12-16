import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export type MenuEntry =
  | { kind?: "item"; label: string; icon?: IconName; onSelect: () => void; danger?: boolean; disabled?: boolean }
  | { kind: "sep" }
  | { kind: "note"; text: string };

interface MenuProps {
  /** Libellé accessible du bouton d'ouverture. */
  label: string;
  entries: readonly MenuEntry[];
  trigger?: ReactNode;
  triggerClassName?: string;
  align?: "left" | "right";
  /** Ouvre le menu vers le haut (bas d'écran). */
  up?: boolean;
}

/** Menu déroulant au clavier (flèches, Échap) et à la souris. */
export function Menu({ label, entries, trigger, triggerClassName = "ibtn", align = "right", up = false }: MenuProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const items = () => Array.from(wrap.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
    items()[0]?.focus();
    function onDown(e: MouseEvent) {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      const list = items();
      const index = list.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        list[(index + 1) % list.length]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        list[(index - 1 + list.length) % list.length]?.focus();
      } else if (e.key === "Tab") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={wrap} style={{ position: "relative", display: "inline-flex" }}>
      <button
        ref={button}
        type="button"
        className={triggerClassName}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        title={trigger ? undefined : label}
        onClick={() => setOpen((o) => !o)}
      >
        {trigger ?? <Icon name="dots" size={18} />}
      </button>
      {open && (
        <div
          id={id}
          className="menu"
          role="menu"
          aria-label={label}
          style={{ [align === "right" ? "right" : "left"]: 0, ...(up ? { bottom: "calc(100% + 6px)" } : { top: "calc(100% + 6px)" }) }}
        >
          {entries.map((entry, i) => {
            if (entry.kind === "sep") return <div key={i} className="menu-sep" role="separator" />;
            if (entry.kind === "note") return <div key={i} className="menu-note">{entry.text}</div>;
            return (
              <button
                key={i}
                type="button"
                role="menuitem"
                className={entry.danger ? "red" : undefined}
                disabled={entry.disabled}
                onClick={() => {
                  setOpen(false);
                  entry.onSelect();
                }}
              >
                {entry.icon && <Icon name={entry.icon} size={16} />}
                {entry.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
