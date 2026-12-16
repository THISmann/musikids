import { z } from "zod";
import { IdSchema, text, TimestampSchema, ToneSchema } from "./common";

export const RoleSchema = z.enum(["teacher", "admin"]);
export type Role = z.infer<typeof RoleSchema>;

export const StaffUserSchema = z.object({
  id: IdSchema,
  role: RoleSchema,
  firstName: z.string().max(60),
  lastName: z.string().max(60),
  /** Nom affiché aux élèves et dans le menu (« M. Martin »). */
  displayName: z.string().max(80),
  email: z.email(),
  school: z.string().max(120),
  tone: ToneSchema,
  twoFactorEnabled: z.boolean(),
  /** La double authentification ne peut pas être désactivée (administrateurs). */
  twoFactorRequired: z.boolean(),
  notifications: z.object({
    newSubmission: z.boolean(),
    weeklyDigest: z.boolean(),
    inactiveStudents: z.boolean(),
  }),
});
export type StaffUser = z.infer<typeof StaffUserSchema>;

export const SessionSchema = z.object({
  accessToken: z.string().min(20),
  expiresAt: TimestampSchema,
  user: StaffUserSchema,
});
export type Session = z.infer<typeof SessionSchema>;

export const LoginRequestSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
  remember: z.boolean(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const LoginResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), session: SessionSchema }),
  z.object({ status: z.literal("2fa"), challengeId: z.string().min(20), expiresAt: TimestampSchema }),
]);
export type LoginResult = z.infer<typeof LoginResultSchema>;

export const TwoFactorRequestSchema = z.object({
  challengeId: z.string().min(20).max(100),
  code: z.string().regex(/^\d{6}$/, "Code à 6 chiffres"),
});
export type TwoFactorRequest = z.infer<typeof TwoFactorRequestSchema>;

/** Règle de mot de passe des comptes adultes (ANSSI : longueur avant complexité). */
export const PASSWORD_MIN = 12;
export const NewPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, `Au moins ${PASSWORD_MIN} caractères`)
  .max(200)
  .refine((v) => /[a-zA-Z]/.test(v) && /[^a-zA-Z]/.test(v), "Mélangez lettres et chiffres ou symboles");

export const ProfilePatchSchema = z.object({
  displayName: text(80, 2).optional(),
  school: text(120, 2).optional(),
  notifications: StaffUserSchema.shape.notifications.partial().optional(),
});

export const PasswordChangeSchema = z.object({
  current: z.string().min(1).max(200),
  next: NewPasswordSchema,
});

export const TwoFactorSetupSchema = z.object({
  secret: z.string().regex(/^[A-Z2-7]{16,64}$/),
  uri: z.string().startsWith("otpauth://totp/"),
});
export type TwoFactorSetup = z.infer<typeof TwoFactorSetupSchema>;
