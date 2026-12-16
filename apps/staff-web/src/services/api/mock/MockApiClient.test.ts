import { isApiError, type ApiErrorCode } from "../ApiClient";
import { MockApiClient } from "./MockApiClient";

const TEACHER = { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!" };
const ADMIN = { email: "c.dubois@musikids.fr", password: "Partition-2026!" };
const OTHER_ADMIN = { email: "k.benali@musikids.fr", password: "Partition-2026!" };

async function rejectsWith(promise: Promise<unknown>, code: ApiErrorCode) {
  const error: unknown = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(isApiError(error, code), `attendu ${code}, reçu ${String(error)}`).toBe(true);
}

async function signIn(api: MockApiClient, account: { email: string; password: string }) {
  const result = await api.login({ ...account, remember: false });
  if (result.status === "ok") return result.session;
  const code = await api.demo.currentCode(account.email);
  return api.verifyTwoFactor({ challengeId: result.challengeId, code: code ?? "" });
}

describe("serveur simulé : authentification et droits", { timeout: 30_000 }, () => {
  let api: MockApiClient;

  beforeEach(async () => {
    api = new MockApiClient();
    await api.demo.reset();
  });

  it("connecte un enseignant sans 2FA", async () => {
    const result = await api.login({ ...TEACHER, remember: false });
    expect(result.status).toBe("ok");
  });

  it("répond pareil pour un mauvais mot de passe et un compte inconnu", async () => {
    await rejectsWith(api.login({ email: TEACHER.email, password: "mauvais-mot-de-passe", remember: false }), "invalid_credentials");
    await rejectsWith(api.login({ email: "inconnu@example.org", password: "mauvais-mot-de-passe", remember: false }), "invalid_credentials");
  });

  it("bloque après 5 échecs de connexion", async () => {
    for (let i = 0; i < 4; i++) await rejectsWith(api.login({ email: TEACHER.email, password: `faux-${String(i)}-xxxxx`, remember: false }), "invalid_credentials");
    await rejectsWith(api.login({ email: TEACHER.email, password: "faux-final-xxxxx", remember: false }), "locked");
    await rejectsWith(api.login({ ...TEACHER, remember: false }), "locked");
  });

  it("impose la 2FA aux administrateurs et refuse le rejeu d'un code", async () => {
    const first = await api.login({ ...ADMIN, remember: false });
    expect(first.status).toBe("2fa");
    if (first.status !== "2fa") return;
    await rejectsWith(api.verifyTwoFactor({ challengeId: first.challengeId, code: "000000" }), "invalid_code");
    const code = (await api.demo.currentCode(ADMIN.email)) ?? "";
    const session = await api.verifyTwoFactor({ challengeId: first.challengeId, code });
    expect(session.user.role).toBe("admin");

    const second = await api.login({ ...ADMIN, remember: false });
    if (second.status !== "2fa") throw new Error("2FA attendue");
    await rejectsWith(api.verifyTwoFactor({ challengeId: second.challengeId, code }), "invalid_code");
  });

  it("refuse tout appel sans session", async () => {
    await rejectsWith(api.call("teacher.classes", {}), "unauthorized");
  });

  it("sépare strictement les rôles enseignant et administrateur", async () => {
    await signIn(api, TEACHER);
    expect((await api.call("teacher.classes", {})).length).toBeGreaterThan(0);
    await rejectsWith(api.call("admin.teachers", {}), "forbidden");
    await api.logout();

    await signIn(api, ADMIN);
    expect((await api.call("admin.teachers", {})).length).toBeGreaterThan(0);
    await rejectsWith(api.call("teacher.classes", {}), "forbidden");
  });

  it("ne donne accès qu'aux classes de l'enseignant et valide les entrées", async () => {
    await signIn(api, TEACHER);
    await rejectsWith(api.call("teacher.class", { classId: "classe-d-un-autre" }), "not_found");
    await rejectsWith(api.call("teacher.class", { classId: "" }), "validation");
  });

  it("exige qu'un autre administrateur que l'auteur valide une saisie de recueil", async () => {
    await signIn(api, ADMIN);
    await rejectsWith(api.call("admin.collection.verify", { collectionId: "col-tableau", entryId: "tab-14-1", action: "verify" }), "forbidden");
    await api.logout();

    await signIn(api, OTHER_ADMIN);
    const collections = await api.call("admin.collection.verify", { collectionId: "col-tableau", entryId: "tab-14-1", action: "verify" });
    const entry = collections.find((c) => c.id === "col-tableau")?.entries.find((e) => e.id === "tab-14-1");
    expect(entry?.verification).toBe("verified");
    expect(entry?.verifiedBy).toBe("Karim B.");
  });
});
