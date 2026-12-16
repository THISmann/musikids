/**
 * Extrait la bibliothèque SVG des maquettes (design/maquettes.html) vers
 * public/sprite.svg, pour que l'app et les maquettes partagent les mêmes
 * illustrations. À relancer si les maquettes changent :
 *   node scripts/extract-sprite.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(resolve(root, "../../design/maquettes.html"), "utf8");

const match = /<defs>([\s\S]*?)<\/defs>/.exec(html);
if (!match) throw new Error("Bloc <defs> introuvable dans maquettes.html");

const defs = match[1]
  .replace(/<!--[\s\S]*?-->/g, "")
  .replace(/\n\s*\n/g, "\n");

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Généré par scripts/extract-sprite.mjs à partir de design/maquettes.html. Ne pas éditer. -->
<svg xmlns="http://www.w3.org/2000/svg">
<defs>${defs}</defs>
</svg>
`;
writeFileSync(resolve(root, "public/sprite.svg"), svg, "utf8");
console.log(`public/sprite.svg : ${(defs.match(/<symbol /g) ?? []).length} symboles`);
