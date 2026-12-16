import { create } from "zustand";
import type { Avatar, Instrument, Level, SecretImage, SignupRequest } from "../../services/api/contracts";

/**
 * Brouillon d'inscription, en mémoire seulement : rien n'est écrit sur
 * l'appareil (les images secrètes en particulier). Fermer l'app efface le
 * brouillon.
 */
export interface SignupDraft {
  firstName: string;
  avatar: Avatar;
  age: number | null;
  instrument: Instrument;
  level: Level | null;
  interests: SignupRequest["interests"];
  naming: "latin" | "letters";
  images: SecretImage[];
  parentEmail: string;
  parentConsent: boolean;
}

const initial: SignupDraft = {
  firstName: "",
  avatar: "leaf",
  age: null,
  instrument: "violin",
  level: null,
  interests: [],
  naming: "latin",
  images: [],
  parentEmail: "",
  parentConsent: false,
};

interface DraftState {
  draft: SignupDraft;
  update: (patch: Partial<SignupDraft>) => void;
  reset: () => void;
}

export const useSignupDraft = create<DraftState>()((set) => ({
  draft: initial,
  update: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
  reset: () => set({ draft: initial }),
}));

export const SIGNUP_STEPS = 7;
