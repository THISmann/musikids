/**
 * Contrôles de sécurité sur le build servi par `vite preview` :
 * en-têtes HTTP, CSP et Trusted Types effectivement appliqués, cloisonnement
 * des rôles, 2FA obligatoire pour l'administration, blocage après échecs,
 * aucun jeton dans le stockage du navigateur.
 *
 *   npm run build && npm run preview
 *   BASE_URL=http://127.0.0.1:4174 node scripts/check-security.mjs
 */
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:4174";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const TEACHER = { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!" };
const ADMIN = { email: "c.dubois@musikids.fr", password: "Partition-2026!" };

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`ok   ${name}`);
  } catch (err) {
    results.push({ name, ok: false, error: err.message.split("\n")[0] });
    console.log(`FAIL ${name} : ${err.message.split("\n")[0]}`);
  }
}
const assert = (cond, message) => {
  if (!cond) throw new Error(message);
};

async function fillLogin(page, account) {
  await page.goto(BASE_URL + "/connexion");
  await page.getByLabel("Adresse e-mail").fill(account.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

async function run() {
  await check("en-têtes de sécurité HTTP", async () => {
    const res = await fetch(BASE_URL + "/connexion");
    const h = (name) => res.headers.get(name) ?? "";
    const csp = h("content-security-policy");
    for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "require-trusted-types-for 'script'"]) {
      assert(csp.includes(directive), `CSP sans « ${directive} »`);
    }
    assert(!csp.includes("unsafe-inline") && !csp.includes("unsafe-eval"), "CSP avec unsafe-inline ou unsafe-eval");
    assert(h("x-frame-options") === "DENY", "X-Frame-Options absent");
    assert(h("x-content-type-options") === "nosniff", "nosniff absent");
    assert(h("referrer-policy") === "no-referrer", "Referrer-Policy absente");
    assert(h("strict-transport-security").includes("max-age="), "HSTS absent");
    assert(h("cross-origin-opener-policy") === "same-origin", "COOP absent");
    assert(h("permissions-policy").includes("camera=()"), "Permissions-Policy absente");
  });

  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  try {
    const newPage = async () => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "fr-FR" });
      context.setDefaultTimeout(15_000);
      return context.newPage();
    };

    await check("CSP et Trusted Types bloquent l'injection de code", async () => {
      const page = await newPage();
      await page.goto(BASE_URL + "/connexion");
      const outcome = await page.evaluate(() => {
        const attempt = (fn) => {
          try {
            fn();
            return "autorisé";
          } catch (e) {
            return e.name;
          }
        };
        return {
          innerHTML: attempt(() => {
            document.createElement("div").innerHTML = "<img src=x onerror=alert(1)>";
          }),
          // `eval` et `new Function` ne sont pas testés ici : le protocole DevTools les autorise
          // malgré la CSP (allowUnsafeEvalBlockedByCSP). L'absence de 'unsafe-eval' est vérifiée sur l'en-tête.
          inlineScript: attempt(() => {
            document.createElement("script").textContent = "alert(1)";
          }),
        };
      });
      for (const [sink, result] of Object.entries(outcome)) assert(result !== "autorisé", `${sink} n'est pas bloqué`);
      await page.context().close();
    });

    await check("écran réservé : visiteur renvoyé vers la connexion", async () => {
      const page = await newPage();
      await page.goto(BASE_URL + "/admin/enseignants");
      await page.waitForURL("**/connexion");
      await page.context().close();
    });

    await check("enseignant : pas d'accès au back-office, aucun jeton stocké", async () => {
      const page = await newPage();
      await fillLogin(page, TEACHER);
      await page.waitForURL("**/prof/tableau-de-bord");
      await page.goto(BASE_URL + "/admin/enseignants");
      await page.waitForURL("**/prof/tableau-de-bord");
      const storage = await page.evaluate(() => ({ local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage) }));
      assert(!/token|bearer|eyJ/i.test(storage.local + storage.session), "jeton trouvé dans le stockage du navigateur");
      await page.context().close();
    });

    await check("administration : 2FA obligatoire et code faux refusé", async () => {
      const page = await newPage();
      await fillLogin(page, ADMIN);
      await page.getByRole("heading", { name: "Double authentification" }).waitFor();
      assert(!page.url().includes("/admin/"), "accès au back-office avant la 2FA");
      await page.getByLabel("Chiffre 1 sur 6").focus();
      await page.keyboard.type("000000");
      await page.getByText(/Code incorrect/).waitFor();
      // Le bouton de démonstration n'existe qu'avec le serveur simulé ; en mode http,
      // la connexion avec un vrai code TOTP est couverte par tests/e2e/run.ts.
      const demo = page.getByRole("button", { name: /remplir avec le code/ });
      if (await demo.count()) {
        await demo.click();
        await page.getByRole("button", { name: "Valider", exact: true }).click();
        await page.waitForURL("**/admin/feuilles-de-route");
      }
      await page.context().close();
    });

    await check("blocage après 5 mots de passe faux", async () => {
      const page = await newPage();
      await page.goto(BASE_URL + "/connexion");
      for (let i = 0; i < 5; i++) {
        await page.getByLabel("Adresse e-mail").fill(TEACHER.email);
        await page.getByLabel("Mot de passe", { exact: true }).fill(`mauvais-${String(i)}-secret`);
        await page.getByRole("button", { name: "Se connecter" }).click();
        await page.getByRole("alert").waitFor();
        await page.getByRole("button", { name: "Se connecter" }).and(page.locator(":not([disabled])")).waitFor();
      }
      await page.getByLabel("Mot de passe", { exact: true }).fill(TEACHER.password);
      await page.getByRole("button", { name: "Se connecter" }).click();
      await page.getByRole("alert").filter({ hasText: /Trop d'essais|réessayez/i }).waitFor();
      assert(page.url().endsWith("/connexion"), "connexion acceptée malgré le blocage");
      await page.context().close();
    });
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} contrôle(s) réussi(s).`);
  process.exitCode = failed.length ? 1 : 0;
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
