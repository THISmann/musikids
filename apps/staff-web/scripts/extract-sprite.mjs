/**
 * Extrait la bibliothèque SVG des maquettes web (design/maquettes-web.html)
 * vers public/sprite.svg, pour que l'app et les maquettes partagent les
 * mêmes icônes et illustrations. À relancer si les maquettes changent :
 *   npm run sprite
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(resolve(root, "../../design/maquettes-web.html"), "utf8");

const blocks = [...html.matchAll(/<defs>([\s\S]*?)<\/defs>/g)].map((m) => m[1]);
if (blocks.length === 0) throw new Error("Bloc <defs> introuvable dans maquettes-web.html");

const defs = blocks
  .join("\n")
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\n\s*\n/g, "\n");

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Généré par scripts/extract-sprite.mjs à partir de design/maquettes-web.html. Ne pas éditer. -->
<svg xmlns="http://www.w3.org/2000/svg">
<defs>${defs}</defs>
</svg>
`;
writeFileSync(resolve(root, "public/sprite.svg"), svg, "utf8");
const ids = [...defs.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
console.log(`public/sprite.svg : ${ids.length} symboles`);
console.log(ids.join(" "));
