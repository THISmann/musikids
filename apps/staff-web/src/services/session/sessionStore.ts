import { create } from "zustand";
import { api } from "../api";
import type { LoginRequest, StaffUser } from "../api/contracts/auth";

export type SessionStatus = "loading" | "anonymous" | "authenticated";

/** Raison affichée sur l'écran de connexion après une déconnexion subie. */
export type LogoutReason = "idle" | "expired" | null;

interface SessionState {
  status: SessionStatus;
  user: StaffUser | null;
  reason: LogoutReason;
  init: () => Promise<void>;
  /** Renvoie l'identifiant du défi si un code de double authentification est demandé. */
  login: (request: LoginRequest) => Promise<{ challengeId: string; expiresAt: number } | null>;
  verifyTwoFactor: (challengeId: string, code: string) => Promise<void>;
  logout: (reason?: LogoutReason) => Promise<void>;
  setUser: (user: StaffUser) => void;
}

/**
 * Session de l'adulte connecté. Le jeton d'accès reste dans le client API
 * (mémoire uniquement) ; ici ne figure que le profil affiché.
 */
export const useSession = create<SessionState>()((set, get) => ({
  status: "loading",
  user: null,
  reason: null,

  async init() {
    try {
      const session = await api.restoreSession();
      set(session ? { status: "authenticated", user: session.user } : { status: "anonymous", user: null });
    } catch {
      set({ status: "anonymous", user: null });
    }
  },

  async login(request) {
    const result = await api.login(request);
    if (result.status === "2fa") return { challengeId: result.challengeId, expiresAt: result.expiresAt };
    set({ status: "authenticated", user: result.session.user, reason: null });
    return null;
  },

  async verifyTwoFactor(challengeId, code) {
    const session = await api.verifyTwoFactor({ challengeId, code });
    set({ status: "authenticated", user: session.user, reason: null });
  },

  async logout(reason = null) {
    if (get().status !== "authenticated") return;
    try {
      await api.logout();
    } finally {
      set({ status: "anonymous", user: null, reason });
    }
  },

  setUser(user) {
    set({ user });
  },
}));

/** Déconnexion automatique après 30 minutes sans interaction (poste partagé en salle des profs). */
export const IDLE_TIMEOUT_MS = 30 * 60_000;

export function startIdleWatch(onIdle: () => void, timeoutMs = IDLE_TIMEOUT_MS): () => void {
  let last = Date.now();
  const touch = () => {
    last = Date.now();
  };
  const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
  for (const e of events) window.addEventListener(e, touch, { passive: true });
  const timer = window.setInterval(() => {
    if (Date.now() - last >= timeoutMs) onIdle();
  }, 15_000);
  return () => {
    for (const e of events) window.removeEventListener(e, touch);
    window.clearInterval(timer);
  };
}
