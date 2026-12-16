/**
 * Vérification de bout en bout : se connecte comme enseignant puis comme
 * administratrice (avec 2FA) et parcourt chaque écran sur ordinateur et
 * tablette. Pour chaque écran : erreurs console / CSP, débordement
 * horizontal de la page, capture.
 *
 *   BASE_URL=http://127.0.0.1:4174 node scripts/check-responsive.mjs
 *   VIEWPORTS=bureau node scripts/check-responsive.mjs
 *
 * Utilise le Chrome installé sur la machine (CHROME_PATH pour le changer).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5175";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");

const ALL_VIEWPORTS = [
  { name: "bureau", width: 1440, height: 900, isMobile: false },
  { name: "tablette-paysage", width: 1180, height: 820, isMobile: true },
  { name: "tablette-portrait", width: 820, height: 1180, isMobile: true },
];
const VIEWPORTS = process.env.VIEWPORTS ? ALL_VIEWPORTS.filter((v) => process.env.VIEWPORTS.split(",").includes(v.name)) : ALL_VIEWPORTS;

const TEACHER = { email: "p.martin@tilleuls-musique.fr", password: "Solfege-2026!" };
const ADMIN = { email: "c.dubois@musikids.fr", password: "Partition-2026!" };

const PUBLIC_ROUTES = [
  ["connexion", "/connexion"],
  ["introuvable", "/nexiste-pas"],
];

const TEACHER_ROUTES = [
  ["prof-tableau-de-bord", "/prof/tableau-de-bord"],
  ["prof-classes", "/prof/classes"],
  ["prof-classe-eleves", "/prof/classes/c-initiation-1"],
  ["prof-classe-equipes", "/prof/classes/c-initiation-1/equipes"],
  ["prof-classe-devoirs", "/prof/classes/c-initiation-1/devoirs"],
  ["prof-classe-quiz", "/prof/classes/c-initiation-1/quiz"],
  ["prof-classe-annonces", "/prof/classes/c-initiation-1/annonces"],
  ["prof-classe-reglages", "/prof/classes/c-initiation-1/reglages"],
  ["prof-catalogue", "/prof/catalogue"],
  ["prof-categorie", "/prof/catalogue/nom-fa"],
  ["prof-donner", "/prof/donner"],
  ["prof-suivi-feuille-route", "/prof/feuilles-de-route/rm-solfege-init1"],
  ["prof-devoirs", "/prof/devoirs"],
  ["prof-resultats", "/prof/devoirs/hw-clapback-2/resultats"],
  ["prof-corrections", "/prof/corrections"],
  ["prof-quiz", "/prof/quiz"],
  ["prof-quiz-composer", "/prof/quiz/qz-jeudi"],
  ["prof-statistiques", "/prof/statistiques"],
  ["prof-parametres", "/prof/parametres"],
];

const ADMIN_ROUTES = [
  ["admin-feuilles-de-route", "/admin/feuilles-de-route"],
  ["admin-editeur-feuille-route", "/admin/feuilles-de-route/rm-solfege-init1"],
  ["admin-cours", "/admin/cours"],
  ["admin-editeur-cours", "/admin/cours/course-init1-7"],
  ["admin-banque-questions", "/admin/banques/bank-init1-7"],
  ["admin-ateliers", "/admin/ateliers"],
  ["admin-themes", "/admin/exercices"],
  ["admin-categorie", "/admin/exercices?theme=t-lecture&categorie=nom-fa"],
  ["admin-exercice-parametrique", "/admin/exercices/ex-nom-fa-1"],
  ["admin-dictee", "/admin/exercices/ex-dictee-melodique-1"],
  ["admin-recueils", "/admin/recueils"],
  ["admin-recueil-canons", "/admin/recueils?recueil=col-canons"],
  ["admin-canon", "/admin/canons/canon-42"],
  ["admin-enseignants", "/admin/enseignants"],
  ["admin-instruments", "/admin/instruments"],
  ["admin-moderation", "/admin/moderation"],
  ["admin-statistiques", "/admin/statistiques"],
  ["admin-journal", "/admin/journal"],
  ["admin-parametres", "/admin/parametres"],
];

const problems = [];

function watch(page, label) {
  const state = { route: "" };
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      const text = msg.text();
      if (text.includes("[vite]") || text.includes("Download the React DevTools")) return;
      problems.push({ where: `${label} ${state.route}`, kind: `console.${msg.type()}`, text });
    }
  });
  page.on("pageerror", (err) => problems.push({ where: `${label} ${state.route}`, kind: "pageerror", text: err.message }));
  return state;
}

async function settle(page) {
  await page.waitForSelector("#main", { timeout: 10_000 });
  // Attend la fin des squelettes de chargement (réponses du serveur simulé).
  await page.waitForFunction(() => !document.querySelector(".skeleton, .spinner"), null, { timeout: 8_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
}

async function inspect(page, viewport, name, path, state) {
  state.route = path;
  await page.goto(BASE_URL + path, { waitUntil: "load" });
  try {
    await settle(page);
  } catch {
    const text = await page.evaluate(() => document.body.innerText.slice(0, 200));
    problems.push({ where: `${viewport.name} ${path}`, kind: "écran vide", text: `#main absent. Texte : ${JSON.stringify(text)}` });
    await page.screenshot({ path: join(OUT, viewport.name, `${name}.png`) });
    return page.url().replace(BASE_URL, "");
  }
  const result = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const offenders = [];
    for (const el of document.querySelectorAll("#root *")) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1 && getComputedStyle(el).position !== "fixed") {
        offenders.push(`${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(" ").slice(0, 2).join(".")} → ${Math.round(r.right)}px`);
      }
    }
    return { scrollWidth: document.documentElement.scrollWidth, vw, offenders: offenders.slice(0, 5), url: location.pathname + location.search };
  });
  if (result.scrollWidth > result.vw) {
    problems.push({ where: `${viewport.name} ${path}`, kind: "débordement", text: `${result.scrollWidth}px > ${result.vw}px : ${result.offenders.join(", ")}` });
  }
  await page.screenshot({ path: join(OUT, viewport.name, `${name}.png`) });
  return result.url;
}

/** Connexion par le formulaire ; la 2FA est remplie avec l'aide de démonstration. */
async function login(page, account) {
  await page.goto(BASE_URL + "/connexion");
  await settle(page);
  await page.getByLabel("Adresse e-mail").fill(account.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  const twoFactor = page.getByRole("heading", { name: "Double authentification" });
  const home = page.waitForURL(/\/(prof|admin)\//, { timeout: 15_000 });
  await Promise.race([twoFactor.waitFor({ timeout: 15_000 }), home]);
  if (await twoFactor.isVisible()) {
    await page.getByRole("button", { name: /remplir avec le code/ }).click();
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    await home;
  }
}

async function run() {
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const visited = [];
  try {
    for (const viewport of VIEWPORTS) {
      await mkdir(join(OUT, viewport.name), { recursive: true });
      const contextOptions = {
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.isMobile,
        hasTouch: viewport.isMobile,
        locale: "fr-FR",
      };

      for (const [account, routes] of [
        [null, PUBLIC_ROUTES],
        [TEACHER, TEACHER_ROUTES],
        [ADMIN, ADMIN_ROUTES],
      ]) {
        const context = await browser.newContext(contextOptions);
        const page = await context.newPage();
        const state = watch(page, viewport.name);
        if (account) {
          state.route = `/connexion (${account.email})`;
          await login(page, account);
        }
        for (const [name, path] of routes) visited.push([viewport.name, path, await inspect(page, viewport, name, path, state)]);
        await context.close();
      }
      console.log(`${viewport.name} : terminé`);
    }
  } finally {
    await browser.close();
  }

  await writeFile(join(OUT, "report.json"), JSON.stringify({ baseUrl: BASE_URL, visited, problems }, null, 2));
  for (const [vp, path, url] of visited) if (path !== url) console.log(`  ${vp} ${path} → ${url}`);
  console.log(`\n${visited.length} écrans vérifiés, ${problems.length} problème(s).`);
  for (const p of problems) console.log(`- [${p.kind}] ${p.where} : ${p.text}`);
  process.exitCode = problems.length ? 1 : 0;
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
