import { afterAll, describe, expect, it } from "vitest";
import { ADMIN, Client, LEA, STAFF_ORIGIN, STUDENT_ORIGIN, TEACHER, staffLogin } from "../system/helpers";
import { authRequest, clearLockouts } from "./support";

/**
 * API2 / API6 — résistance à la force brute et à la pulvérisation.
 *
 * Ce fichier bloque volontairement des comptes et l'adresse IP du poste de
 * test ; il passe en dernier (ordre alphabétique) et nettoie les compteurs
 * ensuite. La passerelle limite déjà /v1/auth/* à 60 req/min par IP ;
 * `authRequest` patiente sur ce 429-là pour mesurer les verrous d'identity.
 */

// Tous les compteurs touchés ici sont effacés à la fin pour laisser la pile propre.
afterAll(() => {
  clearLockouts();
});

async function staffAttempt(email: string, password: string) {
  return authRequest<{ status?: string; message?: string }>(new Client(STAFF_ORIGIN), "POST", "/v1/auth/staff", { email, password, remember: false });
}

async function studentAttempt(code: string) {
  return authRequest<{ message?: string }>(new Client(STUDENT_ORIGIN), "POST", "/v1/auth/student", { code, images: ["moon", "cloud", "heart"] });
}

describe("verrou par compte", () => {
  it("les mots de passe faux pour une adresse finissent par bloquer le compte (423)", async () => {
    clearLockouts();
    const email = TEACHER.email;
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await staffAttempt(email, "Mauvais-2026!")).status);
    // 5 essais autorisés : le dernier échec déclenche le blocage (423), les précédents renvoient 401.
    expect(statuses.filter((s) => s === 401).length).toBeGreaterThanOrEqual(4);
    expect(statuses).toContain(423);
    const locked = await staffAttempt(email, TEACHER.password);
    expect(locked.status).toBe(423);
    clearLockouts();
    expect((await staffLogin(TEACHER)).token).toBeTruthy();
  });

  it("les combinaisons d'images fausses pour un code finissent par bloquer le compte (423)", async () => {
    clearLockouts();
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await studentAttempt(LEA.code)).status);
    expect(statuses.filter((s) => s === 401).length).toBeGreaterThanOrEqual(4);
    expect(statuses).toContain(423);
    expect(statuses.at(-1)).toBe(423);
    clearLockouts();
  });
});

describe("pulvérisation par adresse IP", () => {
  it("un mot de passe essayé sur beaucoup d'adresses finit bloqué par IP (429)", async () => {
    clearLockouts();
    let blocked = 0;
    for (let i = 0; i < 25 && !blocked; i++) {
      const res = await staffAttempt(`cible-${String(i)}@tilleuls-musique.fr`, "Motdepasse-2026!");
      if (res.status === 429 && /réseau/i.test(res.body.message ?? "")) blocked = i + 1;
      else expect(res.status).toBe(401);
    }
    expect(blocked, "le compteur par IP doit se déclencher").toBeGreaterThan(0);
    expect(blocked).toBeLessThanOrEqual(21);
    clearLockouts();
  });

  it("des images essayées sur beaucoup de codes finissent bloquées par IP (429)", async () => {
    clearLockouts();
    let blocked = 0;
    for (let i = 0; i < 45 && !blocked; i++) {
      const res = await studentAttempt(`ZZZ-${String(1000 + i)}`);
      if (res.status === 429 && /réseau/i.test(res.body.message ?? "")) blocked = i + 1;
    }
    expect(blocked, "le compteur par IP doit se déclencher").toBeGreaterThan(0);
    expect(blocked).toBeLessThanOrEqual(41);
    clearLockouts();
  });
});

describe("force brute du code 2FA", () => {
  it("les codes TOTP faux sont plafonnés par compte, tous défis confondus (423)", async () => {
    clearLockouts();
    const client = new Client(STAFF_ORIGIN);
    // Chaque défi n'autorise que 5 codes ; sans plafond par compte, on rouvrirait un défi à l'infini.
    // On épuise plusieurs défis : après ~10 codes faux cumulés, la connexion elle-même doit renvoyer 423.
    let accountLocked = false;
    for (let round = 0; round < 4 && !accountLocked; round++) {
      const login = await authRequest<{ status?: string; challengeId?: string }>(client, "POST", "/v1/auth/staff", { email: ADMIN.email, password: ADMIN.password, remember: false });
      if (login.status === 423) {
        accountLocked = true;
        break;
      }
      expect(login.status).toBe(200);
      expect(login.body.status).toBe("2fa");
      for (let i = 0; i < 5; i++) {
        const verify = await authRequest<{ message?: string }>(client, "POST", "/v1/auth/staff/2fa", { challengeId: login.body.challengeId, code: "000000" });
        // 423 = défi épuisé (reconnexion) ou plafond compte atteint ; dans les deux cas on passe au tour suivant.
        if (verify.status === 423) break;
        expect([400, 401]).toContain(verify.status);
      }
    }
    expect(accountLocked, "la connexion doit finir bloquée par le plafond 2FA par compte").toBe(true);
    clearLockouts();
    expect((await staffLogin(ADMIN)).token).toBeTruthy();
  });
});

describe("force brute du mot de passe actuel (en session)", () => {
  it("les mauvaises vérifications du mot de passe actuel sont plafonnées (423)", async () => {
    clearLockouts();
    const martin = await staffLogin(TEACHER);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await martin.call("me.password", { current: "Faux-2026!", next: "Nouveau-Motdepasse-2026!" })).status);
    expect(statuses.some((s) => s === 400)).toBe(true);
    expect(statuses.at(-1)).toBe(423);
    clearLockouts();
    // Le vrai mot de passe reste inchangé après le verrou.
    expect((await staffLogin(TEACHER)).token).toBeTruthy();
  });
});
