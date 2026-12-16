import { useState, type ReactNode } from "react";
import { create } from "zustand";
import { errorMessage } from "../../services/api";
import { Icon } from "./Icon";
import { Modal } from "./Modal";

/* ---------- Notifications éphémères ---------- */

interface ToastItem {
  id: number;
  text: string;
  tone: "info" | "error";
}

interface ToastState {
  items: ToastItem[];
  push: (text: string, tone?: ToastItem["tone"]) => void;
  dismiss: (id: number) => void;
}

let counter = 0;

const useToastStore = create<ToastState>()((set, get) => ({
  items: [],
  push(text, tone = "info") {
    const id = ++counter;
    set({ items: [...get().items.slice(-3), { id, text, tone }] });
    setTimeout(() => get().dismiss(id), tone === "error" ? 6000 : 3500);
  },
  dismiss(id) {
    set({ items: get().items.filter((t) => t.id !== id) });
  },
}));

export const toast = {
  success: (text: string) => useToastStore.getState().push(text),
  error: (error: unknown) => useToastStore.getState().push(typeof error === "string" ? error : errorMessage(error), "error"),
};

export function Toasts() {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.tone === "error" ? "error" : ""}`} role={t.tone === "error" ? "alert" : "status"}>
          <Icon name={t.tone === "error" ? "alert" : "check"} size={16} />
          <span>{t.text}</span>
          <button type="button" className="ibtn" style={{ color: "#fff", width: 24, height: 24 }} onClick={() => dismiss(t.id)} aria-label="Fermer la notification">
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ---------- Confirmation ---------- */

interface ConfirmRequest {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

const useConfirmStore = create<{ request: ConfirmRequest | null; set: (r: ConfirmRequest | null) => void }>()((set) => ({
  request: null,
  set: (request) => set({ request }),
}));

/** Demande une confirmation explicite avant une action irréversible. */
export function confirmAction(options: { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmStore.getState().set({
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel ?? "Confirmer",
      danger: options.danger ?? false,
      resolve,
    });
  });
}

export function ConfirmHost() {
  const request = useConfirmStore((s) => s.request);
  const set = useConfirmStore((s) => s.set);
  if (!request) return null;
  const answer = (ok: boolean) => {
    request.resolve(ok);
    set(null);
  };
  return (
    <Modal
      title={request.title}
      onClose={() => answer(false)}
      width={460}
      footer={
        <>
          <button type="button" className="wbtn" onClick={() => answer(false)}>
            Annuler
          </button>
          <button type="button" className={`wbtn ${request.danger ? "danger fill" : "pri"}`} onClick={() => answer(true)} data-autofocus>
            {request.confirmLabel}
          </button>
        </>
      }
    >
      <div className="t13 muted">{request.message}</div>
    </Modal>
  );
}

/* ---------- Bouton d'action asynchrone ---------- */

/** Bouton qui se désactive pendant l'action et affiche l'erreur éventuelle. */
export function AsyncButton({
  onClick,
  children,
  className = "wbtn",
  disabled,
  type = "button",
  title,
}: {
  onClick: () => Promise<unknown>;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type={type}
      className={`${className} ${busy ? "busy" : ""}`}
      disabled={disabled ?? busy}
      aria-busy={busy}
      title={title}
      onClick={() => {
        if (busy) return;
        setBusy(true);
        onClick()
          .catch((e: unknown) => toast.error(e))
          .finally(() => setBusy(false));
      }}
    >
      {busy && <span className="spinner" aria-hidden="true" style={{ width: 14, height: 14 }} />}
      {children}
    </button>
  );
}
