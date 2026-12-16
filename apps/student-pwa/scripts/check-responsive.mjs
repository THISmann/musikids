/**
 * Vérification de bout en bout : parcourt chaque écran en mode découverte
 * puis avec le compte de démonstration, sur téléphone et tablette.
 * Pour chaque écran : erreurs console / CSP, débordement horizontal, capture.
 *
 *   BASE_URL=http://127.0.0.1:4173 node scripts/check-responsive.mjs
 *
 * Utilise le Chrome installé sur la machine (CHROME_PATH pour le changer).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:5173";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844, isMobile: true },
  { name: "tablette-portrait", width: 820, height: 1180, isMobile: true },
  { name: "tablette-paysage", width: 1180, height: 820, isMobile: true },
];

const PUBLIC_ROUTES = [
  ["bienvenue", "/"],
  ["commencer", "/commencer"],
  ["connexion", "/connexion"],
  ["inscription", "/inscription/1"],
  ["parent", "/parent"],
  ["installer", "/installer"],
];

const GUEST_ROUTES = [
  ["invite-accueil", "/accueil"],
  ["invite-feuille-route", "/cours/solfege"],
  ["invite-atelier-rythme", "/ateliers/rythme"],
  ["invite-classes", "/classes"],
  ["invite-exercice-verrouille", "/exercice/canon"],
];

const STUDENT_ROUTES = [
  ["accueil", "/accueil"],
  ["modules", "/cours"],
  ["feuille-route", "/cours/solfege"],
  ["etape", "/cours/solfege/etape/solfege-1"],
  ["ateliers", "/ateliers"],
  ["atelier-rythme", "/ateliers/rythme"],
  ["classes", "/classes"],
  ["classe", "/classes/initiation-1"],
  ["devoirs", "/devoirs"],
  ["profil", "/profil"],
  ["calibration", "/calibration"],
  ["intervalles", "/exercice/oreille/intervals"],
  ["clapback", "/exercice/clapback?card=1"],
  ["deux-mains", "/exercice/clapback-deux-mains"],
  ["lecture-rythmique", "/exercice/lecture-rythmique"],
  ["lecture-rythmique-carte", "/exercice/lecture-rythmique/9?ligne=16"],
  ["lecture-rythmique-deux-mains", "/exercice/lecture-rythmique/14?ligne=8"],
  ["canon", "/exercice/canon"],
  ["canon-rythme", "/exercice/canon/rythme"],
  ["canon-portee", "/exercice/canon/canon-071"],
  ["metronome", "/metronome"],
  ["dictee-rythmique", "/exercice/dictee-rythmique"],
  ["lecture-notes", "/exercice/lecture-notes?clef=treble"],
  ["dictee", "/exercice/dictee"],
  ["enregistrement", "/devoirs/hw-chant/enregistrer"],
  ["quiz-direct", "/direct/quiz-jeudi"],
  ["quiz-equipe", "/direct/team-intervals"],
  ["introuvable", "/nexiste-pas"],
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
  await page.waitForTimeout(700);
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

async function run() {
  const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
  const visited = [];
  try {
    for (const viewport of VIEWPORTS) {
      await mkdir(join(OUT, viewport.name), { recursive: true });
      const contextOptions = {
        viewport: { width: viewport.width, height: viewport.height },
        isMobile: viewport.isMobile,
        hasTouch: true,
        locale: "fr-FR",
      };

      // Visiteur puis mode découverte.
      const guest = await browser.newContext(contextOptions);
      const gPage = await guest.newPage();
      const gState = watch(gPage, viewport.name);
      for (const [name, path] of PUBLIC_ROUTES) visited.push([viewport.name, path, await inspect(gPage, viewport, name, path, gState)]);
      await gPage.goto(BASE_URL + "/commencer");
      await settle(gPage);
      await gPage.getByRole("button", { name: /Essayer sans compte/ }).click();
      await gPage.waitForURL("**/accueil");
      for (const [name, path] of GUEST_ROUTES) visited.push([viewport.name, path, await inspect(gPage, viewport, name, path, gState)]);
      await guest.close();

      // Compte de démonstration : LEA-4821, soleil → poisson → étoile.
      const student = await browser.newContext(contextOptions);
      const page = await student.newPage();
      const state = watch(page, viewport.name);
      state.route = "/connexion (login)";
      await page.goto(BASE_URL + "/connexion");
      await settle(page);
      await page.getByLabel("Mon code élève").fill("LEA4821");
      await page.getByText("compte trouvé").waitFor({ timeout: 10_000 });
      for (const label of ["Soleil", "Poisson", "Étoile"]) await page.getByRole("button", { name: label, exact: true }).click();
      await page.waitForURL("**/accueil", { timeout: 15_000 });
      for (const [name, path] of STUDENT_ROUTES) visited.push([viewport.name, path, await inspect(page, viewport, name, path, state)]);
      await student.close();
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
