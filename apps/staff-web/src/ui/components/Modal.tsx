import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Pile des fenêtres ouvertes : seule la dernière réagit à Échap. */
const stack: string[] = [];

function useDialogBehaviour(id: string, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    stack.push(id);
    const node = ref.current;
    const preferred = node?.querySelector<HTMLElement>("[data-autofocus]") ?? node?.querySelector<HTMLElement>("input, select, textarea") ?? node;
    preferred?.focus();

    function onKey(event: KeyboardEvent) {
      if (stack.at(-1) !== id || !node) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        close.current();
      } else if (event.key === "Tab") {
        const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
        const first = items[0];
        const last = items.at(-1);
        if (!first || !last) return;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(id), 1);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [id]);

  return ref;
}

interface ModalProps {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  style?: CSSProperties;
}

/** Fenêtre modale accessible : focus piégé, Échap, retour du focus à l'élément d'origine. */
export function Modal({ title, subtitle, onClose, children, footer, width = 600, style }: ModalProps) {
  const id = useId();
  const ref = useDialogBehaviour(id, onClose);
  return createPortal(
    <div
      className="overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className="modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1} style={{ width: `min(${String(width)}px, 100%)`, ...style }}>
        <div className="row between top gap-12">
          <div className="min0">
            <h2 id={`${id}-title`}>{title}</h2>
            {subtitle && <p className="t13 muted mt-4">{subtitle}</p>}
          </div>
          <button type="button" className="ibtn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
        {footer && <div className="row gap-12 end wrap">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Panneau latéral (édition d'une question, détail…). */
export function Drawer({ title, subtitle, onClose, children, footer, width = 460 }: ModalProps) {
  const id = useId();
  const ref = useDialogBehaviour(id, onClose);
  return createPortal(
    <div
      className="overlay drawer-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className="drawer" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1} style={{ width: `min(${String(width)}px, 100vw)` }}>
        <div className="row between gap-12" style={{ padding: "18px 22px", borderBottom: "1px solid var(--ink-100)" }}>
          <div className="min0">
            <h2 id={`${id}-title`} className="t-serif" style={{ fontSize: 20 }}>
              {title}
            </h2>
            {subtitle && <p className="t12 muted">{subtitle}</p>}
          </div>
          <button type="button" className="ibtn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="col gap-16 grow" style={{ padding: "18px 22px", overflowY: "auto" }}>
          {children}
        </div>
        {footer && (
          <div className="row gap-12 end wrap" style={{ padding: "14px 22px", borderTop: "1px solid var(--ink-100)" }}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
