import { hashSecret, verifySecret } from "@musikids/security/crypto";
import { generateTotpSecret, otpauthUri, totpCounter, verifyTotp } from "@musikids/security/totp";
import { ApiError } from "../../ApiClient";
import type { Handlers } from "./context";

type AccountEndpoints = "me.update" | "me.password" | "me.twoFactor.setup" | "me.twoFactor.enable" | "me.twoFactor.disable";

export const accountHandlers: Handlers<AccountEndpoints> = {
  async "me.update"(input, ctx) {
    const user = {
      ...ctx.account.user,
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.school !== undefined ? { school: input.school } : {}),
      notifications: { ...ctx.account.user.notifications, ...input.notifications },
    };
    await ctx.saveAccount({ ...ctx.account, user });
    return user;
  },

  async "me.password"(input, ctx) {
    if (!(await verifySecret(input.current, ctx.account.password))) {
      throw new ApiError("invalid_credentials", "Mot de passe actuel incorrect");
    }
    if (input.next === input.current) throw new ApiError("validation", "Choisissez un mot de passe différent de l'actuel");
    await ctx.saveAccount({ ...ctx.account, password: await hashSecret(input.next) });
    await ctx.revokeOtherSessions();
    return { ok: true };
  },

  async "me.twoFactor.setup"(_input, ctx) {
    if (ctx.account.totpSecret) throw new ApiError("conflict", "La double authentification est déjà active");
    const secret = generateTotpSecret();
    await ctx.saveAccount({ ...ctx.account, pendingTotpSecret: secret });
    return { secret, uri: otpauthUri(secret, ctx.account.email) };
  },

  async "me.twoFactor.enable"(input, ctx) {
    const secret = ctx.account.pendingTotpSecret;
    if (!secret) throw new ApiError("conflict", "Recommencez l'activation");
    const counter = await verifyTotp(secret, input.code, { nowMs: ctx.now });
    if (counter === null) throw new ApiError("invalid_code", "Code incorrect");
    const user = { ...ctx.account.user, twoFactorEnabled: true };
    await ctx.saveAccount({ ...ctx.account, user, totpSecret: secret, pendingTotpSecret: null, totpLastCounter: counter });
    await ctx.revokeOtherSessions();
    return user;
  },

  async "me.twoFactor.disable"(input, ctx) {
    if (ctx.account.user.twoFactorRequired) {
      throw new ApiError("forbidden", "La double authentification est obligatoire pour les administrateurs");
    }
    if (!(await verifySecret(input.password, ctx.account.password))) {
      throw new ApiError("invalid_credentials", "Mot de passe incorrect");
    }
    const user = { ...ctx.account.user, twoFactorEnabled: false };
    await ctx.saveAccount({ ...ctx.account, user, totpSecret: null, totpLastCounter: totpCounter(ctx.now) });
    return user;
  },
};
