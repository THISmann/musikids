/**
 * Démarrage hors ligne réel, en deux temps avec un profil Chrome conservé :
 *
 *   node scripts/check-offline.mjs prepare   # serveur démarré : installe l'app
 *   (arrêter le serveur)
 *   node scripts/check-offline.mjs verify    # serveur arrêté : l'app doit s'ouvrir
 */
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:4173";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PROFILE = join(new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"), "chrome-offline-profile");
const phase = process.argv[2];

const context = await chromium.launchPersistentContext(PROFILE, {
  executablePath: CHROME_PATH,
  headless: true,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const page = context.pages()[0] ?? (await context.newPage());
let ok = false;
try {
  if (phase === "prepare") {
    await page.goto(BASE_URL + "/commencer");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.getByRole("button", { name: /Essayer sans compte/ }).click();
    await page.waitForURL("**/accueil");
    await page.goto(BASE_URL + "/exercice/oreille/intervals");
    await page.getByRole("heading", { name: "Quel intervalle entends-tu ?" }).waitFor();
    ok = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    console.log(ok ? "ok   application installée, service worker aux commandes" : "FAIL service worker absent");
  } else if (phase === "verify") {
    const serverDown = await fetch(BASE_URL).then(() => false, () => true);
    if (!serverDown) throw new Error("Le serveur répond encore : arrête-le avant la vérification.");
    await page.goto(BASE_URL + "/exercice/oreille/intervals");
    await page.getByRole("heading", { name: "Quel intervalle entends-tu ?" }).waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: "Écouter" }).first().click();
    await page.getByRole("radiogroup").getByRole("radio").first().click();
    await page.getByRole("button", { name: "Valider", exact: true }).click();
    await page.locator(".notice").first().waitFor();
    await page.screenshot({ path: join(PROFILE, "..", "hors-ligne.png") });
    ok = true;
    console.log("ok   serveur arrêté : l'exercice s'ouvre et se joue hors ligne");
  } else {
    throw new Error("Usage : node scripts/check-offline.mjs prepare|verify");
  }
} catch (err) {
  console.log(`FAIL ${err.message.split("\n")[0]}`);
} finally {
  await context.close();
}
process.exitCode = ok ? 0 : 1;
