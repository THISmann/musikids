/**
 * Génère les icônes PNG de la PWA à partir de public/favicon.svg, avec le
 * Chrome installé sur la machine (playwright-core n'embarque pas de navigateur).
 *   node scripts/generate-icons.mjs
 * Variable CHROME_PATH pour un autre emplacement de Chrome.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const svg = readFileSync(resolve(root, "public/favicon.svg"), "utf8");
const executablePath =
  process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

const targets = [
  { file: "pwa-192.png", size: 192, padding: 0 },
  { file: "pwa-512.png", size: 512, padding: 0 },
  { file: "apple-touch-icon.png", size: 180, padding: 0, square: true },
  // Zone de sécurité « maskable » : le logo tient dans 80 % du carré.
  { file: "pwa-maskable-512.png", size: 512, padding: 0.1, square: true },
];

const browser = await chromium.launch({ executablePath });
const page = await browser.newPage();
for (const { file, size, padding, square } of targets) {
  const inner = Math.round(size * (1 - 2 * padding));
  const bg = square ? "#23837D" : "transparent";
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:${bg};display:grid;place-items:center;width:${size}px;height:${size}px">` +
      svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `).replace(square ? 'rx="112"' : "§", 'rx="0"') +
      "</body>",
  );
  await page.screenshot({ path: resolve(root, "public", file), omitBackground: !square });
  console.log(`public/${file}`);
}
await browser.close();
