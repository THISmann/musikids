import { create } from "zustand";
import { api } from "../api";
import type { LoginRequest, Profile, SettingsPatch, SignupRequest } from "../api/contracts";
import { loadPreferences, savePreferences, type Preferences } from "../storage/preferences";

/**
 * État de session de l'application.
 *
 * - `loading` : restauration en cours au démarrage ;
 * - `anonymous` : aucun choix fait (écrans d'accueil) ;
 * - `guest` : mode découverte, contenus gratuits uniquement ;
 * - `authenticated` : élève connecté.
 *
 * Le jeton d'accès n'est pas ici : il reste encapsulé dans le client d'API.
 */
export type SessionStatus = "loading" | "anonymous" | "guest" | "authenticated";

interface SessionState {
  status: SessionStatus;
  profile: Profile | null;
  preferences: Preferences;
  init: () => Promise<void>;
  login: (request: LoginRequest) => Promise<Profile>;
  signup: (request: SignupRequest) => Promise<Profile>;
  logout: () => Promise<void>;
  enterGuest: () => void;
  leaveGuest: () => void;
  updateSettings: (patch: SettingsPatch) => Promise<void>;
  setPreferences: (patch: Partial<Preferences>) => void;
}

export const useSession = create<SessionState>()((set, get) => ({
  status: "loading",
  profile: null,
  preferences: loadPreferences(),

  async init() {
    const session = await api.restoreSession().catch(() => null);
    if (session) {
      set({ status: "authenticated", profile: session.profile });
      get().setPreferences({ guest: false, naming: session.profile.naming });
    } else {
      set({ status: get().preferences.guest ? "guest" : "anonymous", profile: null });
    }
  },

  async login(request) {
    const session = await api.login(request);
    set({ status: "authenticated", profile: session.profile });
    get().setPreferences({ guest: false, naming: session.profile.naming });
    return session.profile;
  },

  async signup(request) {
    const session = await api.signup(request);
    set({ status: "authenticated", profile: session.profile });
    get().setPreferences({ guest: false, naming: session.profile.naming });
    return session.profile;
  },

  async logout() {
    await api.logout().catch(() => undefined);
    set({ status: "anonymous", profile: null });
    get().setPreferences({ guest: false });
  },

  enterGuest() {
    get().setPreferences({ guest: true });
    set({ status: "guest" });
  },

  leaveGuest() {
    get().setPreferences({ guest: false });
    set({ status: "anonymous" });
  },

  async updateSettings(patch) {
    const before = { profile: get().profile, naming: get().preferences.naming };
    if (patch.naming) get().setPreferences({ naming: patch.naming });
    if (get().status !== "authenticated" || !before.profile) return;
    set({ profile: { ...before.profile, ...patch } });
    try {
      set({ profile: await api.updateSettings(patch) });
    } catch (error) {
      set({ profile: before.profile });
      get().setPreferences({ naming: before.naming });
      throw error;
    }
  },

  setPreferences(patch) {
    const preferences = { ...get().preferences, ...patch };
    savePreferences(preferences);
    set({ preferences });
  },
}));

/** Identifiant du profil courant pour le stockage local. */
export function currentProfileId(): string {
  const { status, profile } = useSession.getState();
  return status === "authenticated" && profile ? profile.id : "guest";
}
