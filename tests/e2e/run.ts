/**
 * Tests de bout en bout : les deux front-ends construits en mode `http`,
 * branchés sur la pile Docker (passerelle sur 127.0.0.1:8787).
 *
 *   npm run stack:reset
 *   (apps construites avec VITE_API_MODE=http, servies sur 4300 et 4301)
 *   npx tsx tests/e2e/run.ts
 *
 * Scénarios : élève sur téléphone, enseignant et administratrice sur
 * ordinateur, et un quiz en direct croisé (le professeur pilote dans
 * l'espace enseignant, Léa répond dans la PWA). Les captures sont écrites
 * dans tests/e2e/out/. Toute réponse 5xx de l'API compte comme un échec.
 */
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page } from "playwright-core";
import { totp } from "@musikids/security/totp";

const STUDENT_URL = process.env.STUDENT_URL ?? "http://127.0.0.1:4300";
const STAFF_URL = process.env.STAFF_URL ?? "http://127.0.0.1:4301";
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8787";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const OUT = join(ROOT, "tests", "e2e", "out");
const ONLY = process.env.ONLY?.split(",");

const TEACHER = { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!" };
const ADMIN = { email: "c.dubois@musikids.fr", password: "Partition-2026!" };

/** Secrets TOTP des comptes de démonstration, générés dans `.env` par `npm run secrets`. */
function demoTotpSecret(email: string): string {
  const line = readFileSync(join(ROOT, ".env"), "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("DEMO_TOTP_SECRETS="));
  const entry = line?.slice("DEMO_TOTP_SECRETS=".length).split(",").find((e) => e.startsWith(`${email}:`));
  if (!entry) throw new Error(`Secret TOTP de démonstration absent pour ${email}`);
  return entry.slice(email.length + 1);
}

interface Problem {
  where: string;
  kind: string;
  text: string;
}
const problems: Problem[] = [];
const notes: string[] = [];
const passed: string[] = [];

async function scenario(name: string, page: Page, fn: () => Promise<void>) {
  if (ONLY && !ONLY.includes(name)) return;
  const started = Date.now();
  try {
    await fn();
    passed.push(name);
    console.log(`ok   ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  } catch (err) {
    const text = (err as Error).message.split("\n")[0] ?? "";
    problems.push({ where: name, kind: "échec", text });
    console.log(`FAIL ${name} : ${text}`);
    await page.screenshot({ path: join(OUT, `echec-${name}.png`) }).catch(() => undefined);
  }
}

const shot = (page: Page, name: string) => page.screenshot({ path: join(OUT, `${name}.png`) });

async function newPage(browser: Browser, device: "phone" | "desktop"): Promise<Page> {
  const context = await browser.newContext(
    device === "phone"
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" }
      : { viewport: { width: 1440, height: 900 }, locale: "fr-FR" },
  );
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() !== "error" && msg.type() !== "warning") return;
    // Les refus attendus (401 au démarrage sans session, 4xx des scénarios de refus) sont notés à part.
    if (msg.text().startsWith("Failed to load resource") && / 4\d\d /.test(msg.text())) return;
    problems.push({ where: page.url(), kind: `console.${msg.type()}`, text: msg.text() });
  });
  page.on("pageerror", (err) => problems.push({ where: page.url(), kind: "pageerror", text: err.message }));
  page.on("response", (res) => {
    if (!res.url().startsWith(API_URL)) return;
    const path = new URL(res.url()).pathname;
    if (res.status() >= 500) problems.push({ where: page.url(), kind: `API ${String(res.status())}`, text: `${res.request().method()} ${path}` });
    else if (res.status() >= 400) notes.push(`${String(res.status())} ${res.request().method()} ${path}`);
  });
  return page;
}

/* ---------- Connexions ---------- */

async function studentLogin(page: Page) {
  await page.goto(STUDENT_URL + "/connexion");
  await page.getByLabel("Mon code élève").fill("LEA4821");
  await page.getByText("compte trouvé").waitFor();
  for (const label of ["Soleil", "Poisson", "Étoile"]) await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForURL("**/accueil");
}

async function staffLogin(page: Page, account: { email: string; password: string }) {
  await page.goto(STAFF_URL + "/connexion");
  await page.getByLabel("Adresse e-mail").fill(account.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  const home = page.waitForURL(/\/(prof|admin)\//);
  const twoFactor = page.getByRole("heading", { name: "Double authentification" });
  await Promise.race([home, twoFactor.waitFor()]);
  if (await twoFactor.isVisible()) {
    // Vrai code TOTP calculé depuis le secret, comme le ferait l'application d'authentification.
    // Le champ (6 cases) a le focus et valide seul au sixième chiffre.
    for (let attempt = 0; attempt < 2; attempt++) {
      const code = await totp(demoTotpSecret(account.email));
      await page.keyboard.type(code.slice(0, 5), { delay: 40 });
      if (attempt === 0) await shot(page, "admin-double-authentification");
      await page.keyboard.type(code.slice(5));
      const refused = page.getByRole("alert");
      await Promise.race([home, refused.waitFor()]);
      if (!(await refused.isVisible())) break;
      // Code déjà utilisé dans cette fenêtre de 30 s (anti-rejeu) : on attend la suivante.
      await page.waitForTimeout(30_500 - (Date.now() % 30_000));
      await page.getByLabel("Chiffre 6 sur 6").click();
      for (let i = 0; i < 12; i++) await page.keyboard.press("Backspace");
      await page.getByLabel("Chiffre 1 sur 6").click();
    }
    await home;
  }
}

async function answerChoices(page: Page) {
  for (let i = 0; i < 20; i++) {
    await page.getByRole("radiogroup").getByRole("radio").first().click();
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    const next = page.getByRole("button", { name: /Question suivante|Voir mon résultat/ });
    const label = await next.textContent();
    await next.click();
    if (label?.includes("Voir mon résultat")) return;
  }
  throw new Error("Le quiz ne se termine pas");
}

/* ---------- Scénarios ---------- */

async function studentScenarios(student: Page) {
  await scenario("eleve-connexion", student, async () => {
    await studentLogin(student);
    await student.getByText("Léa").first().waitFor();
    await shot(student, "eleve-accueil");
  });

  await scenario("eleve-classes-et-devoirs", student, async () => {
    await student.goto(STUDENT_URL + "/classes");
    await student.getByText(/Initiation 1/).first().waitFor();
    await shot(student, "eleve-classes");
    await student.goto(STUDENT_URL + "/devoirs");
    await student.waitForLoadState("networkidle");
    await shot(student, "eleve-devoirs");
  });

  await scenario("eleve-quiz-etape-progression", student, async () => {
    const saved = student.waitForResponse((r) => r.url().startsWith(`${API_URL}/v1/me/progress/solfege-1`) && r.request().method() === "POST");
    await student.goto(STUDENT_URL + "/cours/solfege/etape/solfege-1");
    await student.getByRole("button", { name: "Je passe le quiz" }).click();
    await answerChoices(student);
    const res = await saved;
    if (res.status() !== 200) throw new Error(`Progression non enregistrée (${String(res.status())})`);
    await student.getByRole("button", { name: /Continuer la route|Refaire le quiz/ }).waitFor();
    await shot(student, "eleve-quiz-etape-resultat");
  });

  await scenario("eleve-profil-persiste", student, async () => {
    await student.goto(STUDENT_URL + "/profil");
    const letters = student.getByRole("radio", { name: "C D E" });
    const saved = student.waitForResponse((r) => r.url() === `${API_URL}/v1/me` && r.request().method() === "PATCH");
    await letters.click();
    if ((await saved).status() !== 200) throw new Error("Profil non enregistré");
    // Rechargement : le réglage revient du service identity, pas du cache local.
    await student.reload();
    await student.getByRole("radio", { name: "C D E" }).and(student.locator("[aria-checked=true]")).waitFor();
    await shot(student, "eleve-profil");
    await student.getByRole("radio", { name: "Do Ré Mi" }).click();
  });

  await scenario("eleve-session-apres-rechargement", student, async () => {
    await student.goto(STUDENT_URL + "/accueil");
    const refreshed = student.waitForResponse((r) => r.url().endsWith("/v1/auth/refresh"));
    await student.reload();
    if ((await refreshed).status() !== 200) throw new Error("Rafraîchissement de session refusé");
    await student.getByText("Léa").first().waitFor();
  });

  await scenario("eleve-salon-equipe", student, async () => {
    await student.goto(STUDENT_URL + "/direct/team-intervals");
    await student.getByRole("button", { name: "Je suis prêt" }).click();
    await shot(student, "eleve-salon-attente");
    await student.getByRole("heading", { name: "Nos propositions" }).waitFor({ timeout: 25_000 });
    await student.getByRole("group", { name: "Proposer une réponse" }).getByRole("button").first().click();
    await student.waitForTimeout(5_000);
    await shot(student, "eleve-salon-equipe");
    await student.getByRole("button", { name: "Quitter le quiz" }).click().catch(() => undefined);
  });
}

/** Le professeur pilote `quiz-jeudi` depuis l'espace enseignant ; Léa joue depuis la PWA. */
async function crossLiveScenario(teacher: Page, student: Page) {
  await scenario("quiz-direct-croise-prof-eleve", teacher, async () => {
    await teacher.goto(STAFF_URL + "/prof/quiz/quiz-jeudi/attente");
    await teacher.getByText("Salle ouverte").waitFor();
    await student.goto(STUDENT_URL + "/direct/quiz-jeudi");
    await student.getByRole("button", { name: "Je suis prêt" }).click();
    await teacher.locator(".presence", { hasText: "Léa" }).getByText(/prêt/i).waitFor();
    await shot(teacher, "prof-direct-salle-attente");
    await shot(student, "eleve-direct-salle-attente");

    const start = teacher.getByRole("button", { name: "Lancer le quiz" });
    await start.and(teacher.locator(":not([disabled])")).click();
    await teacher.waitForURL("**/direct");

    const leaRow = teacher.locator("li", { hasText: "Léa" });
    for (let round = 1; round <= 5; round++) {
      await student.getByText("Touche ta réponse").waitFor({ timeout: 20_000 });
      await student.locator(".live-choice:not([disabled])").first().click();
      await student.getByText("Réponse envoyée").waitFor();
      // La réponse de la PWA apparaît en direct chez le professeur (élève + temps de réponse).
      await leaRow.getByText(/ s$/).waitFor();
      // Laisse aux élèves virtuels de la démonstration le temps de répondre.
      await teacher
        .getByText(/^([4-9]|1\d) \/ \d+ ont répondu$/)
        .waitFor({ timeout: 10_000 })
        .catch(() => undefined);
      if (round === 1) {
        await shot(student, "eleve-direct-question");
        await shot(teacher, "prof-direct-pilotage");
      }
      const reveal = teacher.getByRole("button", { name: "Afficher la correction" });
      if (await reveal.isEnabled()) await reveal.click();
      await student.locator(".live-choice.correct").waitFor();
      if (round === 1) {
        await shot(student, "eleve-direct-correction");
        await shot(teacher, "prof-direct-correction");
      }
      await teacher.getByRole("button", { name: /Question suivante|Voir le classement/ }).click();
    }
    await student.getByRole("heading", { name: /place/ }).waitFor({ timeout: 20_000 });
    await teacher.getByRole("link", { name: "Retour aux quiz" }).waitFor();
    await shot(student, "eleve-direct-fin");
    await shot(teacher, "prof-direct-classement");
  });
}

async function teacherScenarios(teacher: Page) {
  await scenario("prof-connexion", teacher, async () => {
    await staffLogin(teacher, TEACHER);
    await teacher.waitForLoadState("networkidle");
    await shot(teacher, "prof-tableau-de-bord");
  });

  await scenario("prof-ajout-eleve-par-code", teacher, async () => {
    await teacher.goto(STAFF_URL + "/prof/classes/c-initiation-1");
    await teacher.getByRole("button", { name: "Ajouter un élève" }).click();
    await teacher.getByLabel("Code élève").fill("PAU1357");
    await teacher.getByText("En attente de validation parentale").waitFor();
    if (await teacher.getByRole("dialog").getByRole("button", { name: "Ajouter à la classe" }).isEnabled()) throw new Error("Ajout possible sans validation parentale");
    await teacher.getByLabel("Code élève").fill("LOU2468");
    await teacher.getByRole("button", { name: "Ajouter Lou à la classe" }).click();
    await teacher.getByRole("dialog").getByRole("button", { name: "Annuler" }).click();
    await teacher.getByText("LOU-2468").waitFor();
    await shot(teacher, "prof-eleve-ajoute");
  });

  await scenario("prof-corrections", teacher, async () => {
    await teacher.goto(STAFF_URL + "/prof/corrections");
    await teacher.waitForLoadState("networkidle");
    await shot(teacher, "prof-corrections");
  });
}

async function teacherLogout(teacher: Page) {
  await scenario("prof-deconnexion", teacher, async () => {
    await teacher.goto(STAFF_URL + "/prof/tableau-de-bord");
    await teacher.getByRole("button", { name: "Menu du compte" }).click();
    await teacher.getByRole("menuitem", { name: "Se déconnecter" }).click();
    await teacher.waitForURL("**/connexion");
    await teacher.goto(STAFF_URL + "/prof/classes");
    await teacher.waitForURL("**/connexion");
  });
}

async function adminScenarios(admin: Page) {
  await scenario("admin-connexion-totp", admin, async () => {
    await staffLogin(admin, ADMIN);
    await admin.waitForLoadState("networkidle");
    await shot(admin, "admin-accueil");
  });

  await scenario("admin-publication-bloquee", admin, async () => {
    await admin.goto(STAFF_URL + "/admin/feuilles-de-route/rm-solfege-init1");
    await admin.getByRole("button", { name: /^Publier la v/ }).click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByText(/14/).first().waitFor();
    if (await dialog.getByRole("button", { name: "Publier maintenant" }).isEnabled()) throw new Error("Publication possible avec une banque de 14 questions");
    await shot(admin, "admin-publication-bloquee");
    await dialog.getByRole("button", { name: "Fermer" }).click();
  });

  await scenario("admin-double-verification", admin, async () => {
    await admin.goto(STAFF_URL + "/admin/recueils");
    const row = admin.getByRole("row", { name: /Carte 14 · ligne 1/ });
    await row.getByRole("button", { name: "Valider" }).click();
    await admin.locator(".toasts").getByText(/un autre administrateur que l'auteur/).waitFor();
    if (!(await row.getByText("À vérifier").isVisible())) throw new Error("L'auteur a pu valider sa propre saisie");
    await shot(admin, "admin-double-verification");
  });

  await scenario("admin-json-refuse", admin, async () => {
    await admin.goto(STAFF_URL + "/admin/exercices/ex-nom-fa-1");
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

  await scenario("admin-moderation-et-journal", admin, async () => {
    await admin.goto(STAFF_URL + "/admin/moderation");
    await admin.getByText("Pseudo signalé par un professeur").first().waitFor();
    await shot(admin, "admin-moderation");
    // Le journal (service audit) reçoit les actions des autres services via l'outbox.
    await admin.goto(STAFF_URL + "/admin/journal");
    await admin.getByText("Enseignant suspendu").first().waitFor();
    await shot(admin, "admin-journal");
  });

  await scenario("admin-suppression-enseignant", admin, async () => {
    await admin.goto(STAFF_URL + "/admin/enseignants");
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
    // La suppression est bien faite côté serveur : elle survit au rechargement.
    await admin.reload();
    await admin.getByRole("row", { name: /Pierre Martin/ }).waitFor();
    if (await admin.getByRole("row", { name: /Hélène Petit/ }).count()) throw new Error("L'enseignante réapparaît après rechargement");
  });
}

async function studentLogout(student: Page) {
  await scenario("eleve-deconnexion", student, async () => {
    await student.goto(STUDENT_URL + "/profil");
    await student.getByRole("button", { name: "Me déconnecter" }).click();
    await student.waitForURL(STUDENT_URL + "/");
    await student.goto(STUDENT_URL + "/devoirs");
    await student.waitForURL("**/commencer");
  });
}

async function run() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
  try {
    const student = await newPage(browser, "phone");
    const teacher = await newPage(browser, "desktop");
    await studentScenarios(student);
    await teacherScenarios(teacher);
    await crossLiveScenario(teacher, student);
    await teacherLogout(teacher);
    await studentLogout(student);

    const admin = await newPage(browser, "desktop");
    await adminScenarios(admin);
  } finally {
    await browser.close();
  }

  const refusals = [...new Set(notes)];
  await writeFile(join(OUT, "report.json"), JSON.stringify({ passed, problems, refusals }, null, 2));
  console.log(`\n${String(passed.length)} scénario(s) réussi(s), ${String(problems.length)} problème(s).`);
  for (const p of problems) console.log(`- [${p.kind}] ${p.where} : ${p.text}`);
  if (refusals.length) console.log(`Refus 4xx observés (attendus) : ${refusals.join(" | ")}`);
  process.exitCode = problems.length ? 1 : 0;
}

run().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
