import { z } from "zod";

/**
 * Bibliothèque d'arrangements : un enseignant dépose un arrangement complet
 * (conducteur PDF, audio, MusicXML) et les parties de chaque instrument.
 * Tous les élèves et enseignants connectés peuvent le télécharger, en entier
 * (ZIP) ou pour un seul instrument (ZIP de cette partie).
 */
export const ArrangementIdSchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Arrangement invalide");
export const ArrangementFileIdSchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Fichier invalide");
/** Clé d'une partie dans l'adresse de téléchargement (déduite de son nom). */
export const PartKeySchema = z.string().regex(/^[a-z0-9-]{1,60}$/, "Partie invalide");

/** Nom de la partie « arrangement complet » (conducteur, audio de l'ensemble…). */
export const FULL_PART = "Arrangement complet";
export const FULL_PART_KEY = "complet";

/** 20 Mo par fichier (limite de la passerelle), 40 fichiers par arrangement. */
export const MAX_ARRANGEMENT_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_ARRANGEMENT_FILES = 40;

export const ArrangementFileKindSchema = z.enum(["pdf", "audio", "musicxml"]);
export type ArrangementFileKind = z.infer<typeof ArrangementFileKindSchema>;

export const ArrangementCreateSchema = z.object({
  title: z.string().trim().min(1, "Titre requis").max(120),
  composer: z.string().trim().max(80).default(""),
});
export type ArrangementCreate = z.input<typeof ArrangementCreateSchema>;

export const PartNameSchema = z.string().trim().min(1, "Partie requise").max(60);

export const ArrangementFileSchema = z.object({
  id: ArrangementFileIdSchema,
  name: z.string().max(160),
  kind: ArrangementFileKindSchema,
  size: z.number().int().min(0),
});
export type ArrangementFile = z.infer<typeof ArrangementFileSchema>;

export const ArrangementPartSchema = z.object({
  key: PartKeySchema,
  name: z.string().max(60),
  full: z.boolean(),
  files: z.array(ArrangementFileSchema).max(MAX_ARRANGEMENT_FILES),
});
export type ArrangementPart = z.infer<typeof ArrangementPartSchema>;

export const ArrangementSchema = z.object({
  id: ArrangementIdSchema,
  title: z.string().max(120),
  composer: z.string().max(80),
  teacher: z.string().max(80),
  /** Déposé par l'enseignant connecté : il peut le modifier. */
  mine: z.boolean(),
  createdAt: z.number().int(),
  size: z.number().int().min(0),
  parts: z.array(ArrangementPartSchema).max(MAX_ARRANGEMENT_FILES),
});
export type Arrangement = z.infer<typeof ArrangementSchema>;
export const ArrangementListSchema = z.array(ArrangementSchema).max(500);

/** Clé d'une partie : son nom en minuscules sans accents, mots reliés par des tirets. */
export function partKey(name: string): string {
  const key = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return key || "partie";
}

const FULL_WORDS = /\b(complet|complete|full|score|conducteur|tutti|ensemble|partition)\b/i;

/**
 * Partie devinée d'après le nom du fichier : « 02_Melodica2_Trompette.pdf »
 * donne « Melodica2 Trompette » ; un conducteur ou un audio d'ensemble va
 * dans l'arrangement complet. L'enseignant peut corriger avant l'envoi.
 */
export function guessPart(fileName: string): string {
  const base = fileName.replace(/\.[^.]*$/, "").replace(/[_]+/g, " ").replace(/^\s*\d+\s*[-. ]\s*/, "").replace(/\s+/g, " ").trim();
  if (!base || FULL_WORDS.test(base)) return FULL_PART;
  return base.slice(0, 60);
}
