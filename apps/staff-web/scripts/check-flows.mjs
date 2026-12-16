/**
 * Scénarios interactifs sur ordinateur, contre le serveur simulé :
 * enseignant (ajout d'un élève par code, quiz en direct de bout en bout,
 * déconnexion) puis administratrice (publication bloquée par une banque
 * trop courte, double vérification, JSON refusé, suppression confirmée).
 *
 *   BASE_URL=http://127.0.0.1:4174 node scripts/check-flows.mjs
 *   ONLY=quiz-direct node scripts/check-flows.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5175";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = join(new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"), "parcours");
const ONLY = process.env.ONLY?.split(",");

const TEACHER = { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!" };
const ADMIN = { email: "c.dubois@musikids.fr", password: "Partition-2026!" };

const problems = [];
const passed = [];

async function scenario(name, page, fn) {
  if (ONLY && !ONLY.includes(name)) return;
  try {
    await fn();
    passed.push(name);
    console.log(`ok   ${name}`);
  } catch (err) {
    problems.push({ where: name, kind: "échec", text: err.message.split("\n")[0] });
    console.log(`FAIL ${name} : ${err.message.split("\n")[0]}`);
    await page.screenshot({ path: join(OUT, `echec-${name}.png`) }).catch(() => undefined);
  }
}

const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });

async function login(page, account) {
  await page.goto(BASE_URL + "/connexion");
  await page.getByLabel("Adresse e-mail").fill(account.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  const home = page.waitForURL(/\/(prof|admin)\//);
  const twoFactor = page.getByRole("heading", { name: "Double authentification" });
  await Promise.race([home, twoFactor.waitFor()]);
  if (await twoFactor.isVisible()) {
    await page.getByRole("button", { name: /remplir avec le code/ }).click();
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    await home;
  }
}

async function newPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "fr-FR" });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on("console", (msg) => {
    if ((msg.type() === "error" || msg.type() === "warning") && !msg.text().includes("[vite]")) {
      problems.push({ where: page.url(), kind: `console.${msg.type()}`, text: msg.text() });
    }
  });
  page.on("pageerror", (err) => problems.push({ where: page.url(), kind: "pageerror", text: err.message }));
  return page;
}

async function run() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });

  try {
    /* ---------- Enseignant ---------- */
    const page = await newPage(browser);
    await login(page, TEACHER);

    await scenario("ajout-eleve-par-code", page, async () => {
      await page.goto(BASE_URL + "/prof/classes/c-initiation-1");
      await page.getByRole("button", { name: "Ajouter un élève" }).click();
      await page.getByLabel("Code élève").fill("PAU1357");
      await page.getByText("En attente de validation parentale").waitFor();
      if (await page.getByRole("dialog").getByRole("button", { name: "Ajouter à la classe" }).isEnabled()) throw new Error("Ajout possible sans validation parentale");
      await page.getByLabel("Code élève").fill("LOU2468");
      await page.getByRole("button", { name: "Ajouter Lou à la classe" }).click();
      // La fenêtre reste ouverte, vidée, pour enchaîner un autre code.
      await page.getByText("Élèves · 19").waitFor();
      await page.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();
      await page.getByText("LOU-2468").waitFor();
      await shot(page, "prof-eleve-ajoute");
    });

    await scenario("quiz-direct", page, async () => {
      await page.goto(BASE_URL + "/prof/quiz/qz-jeudi");
      await page.getByRole("button", { name: "Ouvrir la salle" }).click();
      await page.waitForURL("**/attente");
      const start = page.getByRole("button", { name: "Lancer le quiz" });
      await start.and(page.locator(":not([disabled])")).waitFor({ timeout: 20_000 });
      await shot(page, "prof-quiz-salle-attente");
      await start.click();
      await page.waitForURL("**/direct");
      await page.getByRole("button", { name: /Question suivante|Voir le classement/ }).waitFor({ timeout: 45_000 });
      await shot(page, "prof-quiz-pilotage");
      await page.getByRole("button", { name: "Terminer", exact: true }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: "Terminer" }).click();
      await page.getByText(/classement/i).first().waitFor({ timeout: 20_000 });
      await shot(page, "prof-quiz-classement");
    });

    await scenario("deconnexion", page, async () => {
      await page.goto(BASE_URL + "/prof/tableau-de-bord");
      await page.getByRole("button", { name: "Menu du compte" }).click();
      await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
      await page.waitForURL("**/connexion");
      await page.goto(BASE_URL + "/prof/classes");
      await page.waitForURL("**/connexion");
    });
    await page.context().close();

    /* ---------- Administratrice ---------- */
    const admin = await newPage(browser);
    await login(admin, ADMIN);

    await scenario("publication-bloquee-banque-courte", admin, async () => {
      await admin.goto(BASE_URL + "/admin/feuilles-de-route/rm-solfege-init1");
      await admin.getByRole("button", { name: /^Publier la v/ }).click();
      const dialog = admin.getByRole("dialog");
      await dialog.getByText(/14/).first().waitFor();
      if (await dialog.getByRole("button", { name: "Publier maintenant" }).isEnabled()) throw new Error("Publication possible avec une banque de 14 questions");
      await shot(admin, "admin-publication-bloquee");
      await dialog.getByRole("button", { name: "Fermer" }).click();
    });

    await scenario("double-verification-recueil", admin, async () => {
      await admin.goto(BASE_URL + "/admin/recueils");
      const row = admin.getByRole("row", { name: /Carte 14 · ligne 1/ });
      await row.getByRole("button", { name: "Valider" }).click();
      await admin.locator(".toasts").getByText(/un autre administrateur que l'auteur/).waitFor();
      if (!(await row.getByText("À vérifier").isVisible())) throw new Error("L'auteur a pu valider sa propre saisie");
      await shot(admin, "admin-double-verification");
    });

    await scenario("json-exercice-refuse", admin, async () => {
      await admin.goto(BASE_URL + "/admin/exercices/ex-nom-fa-1");
      await admin.getByRole("tab", { name: "JSON" }).click();
      const field = admin.getByLabel("Paramètres (JSON)");
      await field.fill('{ "mode": "parametric", "clef": "treble", "low": "<script>", "high": "C5" }');
      await admin.getByRole("button", { name: "Appliquer" }).click();
      await admin.getByText(/ : /).filter({ hasText: /low|notesPerStaff|value|questions|racine/ }).first().waitFor();
      await field.fill("{ pas du json");
      await admin.getByRole("button", { name: "Appliquer" }).click();
      await admin.getByText("JSON illisible").waitFor();
      await shot(admin, "admin-json-refuse");
    });

    await scenario("suppression-enseignant-confirmee", admin, async () => {
      await admin.goto(BASE_URL + "/admin/enseignants");
      await admin.getByRole("button", { name: "Actions pour Hélène Petit" }).click();
      await admin.getByRole("menuitem", { name: "Supprimer le compte…" }).click();
      const dialog = admin.getByRole("dialog");
      const confirm = dialog.getByRole("button", { name: "Supprimer définitivement" });
      if (await confirm.isEnabled()) throw new Error("Suppression possible sans saisir le nom");
      await dialog.getByLabel(/Tapez/).fill("Hélène Petit");
      await shot(admin, "admin-suppression-enseignant");
      await confirm.click();
      await dialog.waitFor({ state: "detached" });
      await admin.getByRole("row", { name: /Hélène Petit/ }).waitFor({ state: "detached" });
    });
    await admin.context().close();
  } finally {
    await browser.close();
  }

  await writeFile(join(OUT, "report.json"), JSON.stringify({ passed, problems }, null, 2));
  console.log(`\n${passed.length} scénario(s) réussi(s), ${problems.length} problème(s).`);
  for (const p of problems) console.log(`- [${p.kind}] ${p.where} : ${p.text}`);
  process.exitCode = problems.length ? 1 : 0;
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
