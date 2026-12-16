/**
 * Vérifie la version de production (vite preview ou serveur réel) :
 * en-têtes de sécurité, manifeste, service worker et démarrage hors ligne.
 *
 *   BASE_URL=http://127.0.0.1:4173 node scripts/check-pwa.mjs
 */
import { chromium } from "playwright-core";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:4173";
const CHROME_PATH = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const REQUIRED_HEADERS = ["content-security-policy", "x-content-type-options", "referrer-policy", "permissions-policy", "cross-origin-opener-policy"];

const problems = [];
const check = (ok, text) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${text}`);
  if (!ok) problems.push(text);
};

const browser = await chromium.launch({ executablePath: CHROME_PATH, headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const violations = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") violations.push(msg.text());
  });

  const response = await page.goto(BASE_URL + "/", { waitUntil: "load" });
  const headers = response?.headers() ?? {};
  for (const name of REQUIRED_HEADERS) check(Boolean(headers[name]), `en-tête ${name}`);
  const csp = headers["content-security-policy"] ?? "";
  check(csp.includes("script-src 'self'"), "CSP : scripts limités à l'origine");
  check(!/script-src[^;]*unsafe-(inline|eval)/.test(csp), "CSP : ni unsafe-inline ni unsafe-eval pour les scripts");
  check(csp.includes("require-trusted-types-for 'script'"), "CSP : Trusted Types exigés");
  check(csp.includes("frame-ancestors 'none'"), "CSP : affichage dans une iframe interdit");

  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return null;
    return (await fetch(link.href)).json();
  });
  check(Boolean(manifest?.name && manifest.icons?.length && manifest.start_url && manifest.display === "standalone"), "manifeste valide (nom, icônes, start_url, standalone)");

  const swReady = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 15_000))]);
    return Boolean(reg?.active);
  });
  check(swReady, "service worker installé et actif");

  // Mode découverte puis démarrage sans réseau.
  await page.goto(BASE_URL + "/commencer");
  await page.getByRole("button", { name: /Essayer sans compte/ }).click();
  await page.waitForURL("**/accueil");
  await page.goto(BASE_URL + "/exercice/oreille/intervals");
  await page.getByRole("heading", { name: "Quel intervalle entends-tu ?" }).waitFor();
  check(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), "la page est contrôlée par le service worker");
  const precached = await page.evaluate(async () => {
    const names = await caches.keys();
    const urls = [];
    for (const name of names) for (const req of await (await caches.open(name)).keys()) urls.push(new URL(req.url).pathname);
    return urls;
  });
  check(precached.some((u) => u === "/index.html") && precached.some((u) => u.endsWith(".js")), `écrans mis en cache (${precached.length} fichiers)`);

  const cspViolations = violations.filter((v) => /Content Security Policy|Trusted ?(Type|Script|HTML)/i.test(v));
  check(cspViolations.length === 0, `aucune violation CSP / Trusted Types${cspViolations.length ? ` : ${cspViolations.join(" | ")}` : ""}`);
  const otherErrors = violations.filter((v) => !cspViolations.includes(v) && !v.includes("ERR_INTERNET_DISCONNECTED"));
  check(otherErrors.length === 0, `aucune autre erreur console${otherErrors.length ? ` : ${otherErrors.join(" | ")}` : ""}`);
} finally {
  await browser.close();
}

console.log(`\n${problems.length} problème(s).`);
process.exitCode = problems.length ? 1 : 0;
