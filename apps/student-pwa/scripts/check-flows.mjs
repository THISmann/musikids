/**
 * Scénarios interactifs sur téléphone avec le compte de démonstration :
 * quiz d'étape, jeu d'oreille, noms des notes, quiz en direct complet,
 * salon d'équipe, réglage du profil, déconnexion, accès invité refusé.
 *
 *   BASE_URL=http://127.0.0.1:4173 node scripts/check-flows.mjs
 *
 * Le quiz en direct est joué en entier : compter environ 3 minutes.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5173";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = join(new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"), "parcours");

const problems = [];
const passed = [];

/** ONLY=quiz-etape,deconnexion pour ne lancer que certains scénarios (la connexion est toujours faite). */
const ONLY = process.env.ONLY?.split(",");

async function scenario(name, page, fn) {
  if (ONLY && name !== "connexion-demo" && !ONLY.includes(name)) return;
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

async function login(page) {
  await page.goto(BASE_URL + "/connexion");
  await page.getByLabel("Mon code élève").fill("LEA4821");
  await page.getByText("compte trouvé").waitFor();
  for (const label of ["Soleil", "Poisson", "Étoile"]) await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForURL("**/accueil");
}

/** Répond à un quiz à choix (radiogroup) jusqu'à l'écran de résultat. */
async function answerChoices(page, { listen = false } = {}) {
  for (let i = 0; i < 20; i++) {
    if (listen) {
      await page.getByRole("button", { name: /^(Écouter|Réécouter)$/ }).click();
      await page.waitForTimeout(300);
    }
    await page.getByRole("radiogroup").getByRole("radio").first().click();
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    const next = page.getByRole("button", { name: /Question suivante|Voir mon résultat/ });
    const label = await next.textContent();
    await next.click();
    if (label?.includes("Voir mon résultat")) return;
  }
  throw new Error("Le quiz ne se termine pas");
}

async function run() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on("console", (msg) => {
    if ((msg.type() === "error" || msg.type() === "warning") && !msg.text().includes("[vite]")) {
      problems.push({ where: page.url(), kind: `console.${msg.type()}`, text: msg.text() });
    }
  });
  page.on("pageerror", (err) => problems.push({ where: page.url(), kind: "pageerror", text: err.message }));

  try {
    await scenario("connexion-demo", page, () => login(page));

    await scenario("quiz-etape", page, async () => {
      await page.goto(BASE_URL + "/cours/solfege/etape/solfege-1");
      await page.getByRole("button", { name: "Je passe le quiz" }).click();
      await answerChoices(page);
      await page.getByRole("button", { name: /Continuer la route|Refaire le quiz/ }).waitFor();
      await shot(page, "quiz-etape-resultat");
    });

    await scenario("jeu-intervalles", page, async () => {
      await page.goto(BASE_URL + "/exercice/oreille/intervals");
      await page.getByRole("button", { name: "Écouter" }).first().click();
      await page.getByRole("radiogroup").getByRole("radio").first().click();
      await page.getByRole("button", { name: "Valider", exact: true }).click();
      await page.locator(".notice").first().waitFor();
      await shot(page, "jeu-intervalles-correction");
    });

    await scenario("noms-des-notes", page, async () => {
      await page.goto(BASE_URL + "/exercice/lecture-notes?clef=treble");
      for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Do", exact: true }).click();
      await page.getByRole("button", { name: "Valider", exact: true }).click();
      await page.waitForTimeout(500);
      await shot(page, "noms-des-notes-correction");
    });

    await scenario("quiz-direct-complet", page, async () => {
      await page.goto(BASE_URL + "/direct/quiz-jeudi");
      await page.getByRole("button", { name: "Je suis prêt" }).click();
      let answered = 0;
      const end = page.getByRole("heading", { name: /place/ });
      const deadline = Date.now() + 180_000;
      while (Date.now() < deadline && !(await end.isVisible())) {
        const tile = page.locator(".live-choice:not([disabled])").first();
        if ((await page.getByText("Touche ta réponse").isVisible()) && (await tile.isVisible())) {
          await tile.click();
          answered++;
          if (answered === 1) {
            await page.waitForTimeout(300);
            await shot(page, "quiz-direct-question");
          }
        }
        if (answered === 1 && (await page.locator(".live-choice.correct").isVisible())) await shot(page, "quiz-direct-correction");
        await page.waitForTimeout(500);
      }
      if (!(await end.isVisible())) throw new Error(`Pas d'écran de fin (${answered} réponses données)`);
      if (answered < 5) throw new Error(`Seulement ${answered} questions sur 5 ont pu être répondues`);
      await shot(page, "quiz-direct-fin");
    });

    await scenario("salon-equipe", page, async () => {
      await page.goto(BASE_URL + "/direct/team-intervals");
      await page.getByRole("button", { name: "Je suis prêt" }).click();
      await page.getByRole("heading", { name: "Nos propositions" }).waitFor({ timeout: 20_000 });
      await page.getByRole("group", { name: "Proposer une réponse" }).getByRole("button").first().click();
      await page.waitForTimeout(6_000);
      await shot(page, "salon-equipe");
    });

    await scenario("profil-notation", page, async () => {
      await page.goto(BASE_URL + "/profil");
      const letters = page.getByRole("radio", { name: "C D E" });
      await letters.click();
      if ((await letters.getAttribute("aria-checked")) !== "true") throw new Error("Le choix C D E n'est pas coché");
      await page.waitForTimeout(1_500);
      await page.goto(BASE_URL + "/exercice/lecture-notes?clef=treble");
      await page.getByRole("button", { name: "C", exact: true }).waitFor();
      await page.goto(BASE_URL + "/profil");
      await page.getByRole("radio", { name: "Do Ré Mi" }).click();
    });

    await scenario("session-apres-rechargement", page, async () => {
      await page.goto(BASE_URL + "/accueil");
      await page.reload();
      await page.getByText("Léa").first().waitFor();
    });

    await scenario("deconnexion", page, async () => {
      await page.goto(BASE_URL + "/profil");
      await page.getByRole("button", { name: "Me déconnecter" }).click();
      await page.waitForURL(BASE_URL + "/");
      await page.goto(BASE_URL + "/devoirs");
      await page.waitForURL("**/commencer");
    });

    await scenario("invite-exercice-verrouille", page, async () => {
      await page.goto(BASE_URL + "/commencer");
      await page.getByRole("button", { name: /Essayer sans compte/ }).click();
      await page.waitForURL("**/accueil");
      await page.goto(BASE_URL + "/exercice/dictee");
      await page.getByText("Crée ton compte pour cet exercice").waitFor();
      await page.goto(BASE_URL + "/exercice/oreille/intervals");
      await page.getByRole("heading", { name: "Quel intervalle entends-tu ?" }).waitFor();
      await page.goto(BASE_URL + "/devoirs");
      await page.waitForURL("**/classes");
    });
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
