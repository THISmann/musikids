/**
 * Petit lecteur XML, suffisant pour MusicXML. Il tourne partout (service
 * Node, navigateur, tests) sans `DOMParser`, que la politique Trusted Types
 * de l'application élève interdit. Les DTD et entités externes ne sont
 * jamais chargées ni développées.
 */
export interface XmlNode {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: readonly XmlNode[];
  readonly text: string;
}

interface OpenNode {
  name: string;
  attributes: Record<string, string>;
  children: OpenNode[];
  text: string;
}

const MAX_DEPTH = 64;
const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex: string | undefined, dec: string | undefined, name: string | undefined) => {
    if (name) return ENTITIES[name] ?? whole;
    const code = hex ? Number.parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

function readAttributes(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of source.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1] as string] = decode(m[2] ?? m[3] ?? "");
  return out;
}

/** Fin d'une balise : le premier « > » hors guillemets. */
function tagEnd(source: string, from: number): number {
  let quote = "";
  for (let i = from; i < source.length; i++) {
    const c = source.charAt(i);
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (c === ">") return i;
  }
  return -1;
}

function skipTo(source: string, marker: string, from: number): number {
  const at = source.indexOf(marker, from);
  if (at < 0) throw new Error("Fichier XML incomplet");
  return at + marker.length;
}

/** Fin du `<!DOCTYPE …>`, y compris un sous-ensemble interne entre crochets. */
function skipDoctype(source: string, from: number): number {
  const end = tagEnd(source, from);
  const bracket = source.indexOf("[", from);
  if (bracket >= 0 && bracket < end) return skipTo(source, ">", skipTo(source, "]", bracket));
  if (end < 0) throw new Error("Fichier XML incomplet");
  return end + 1;
}

export function parseXml(input: string): XmlNode {
  const source = input.replace(/^﻿/, "");
  const root: OpenNode = { name: "", attributes: {}, children: [], text: "" };
  const stack: OpenNode[] = [root];
  const top = () => stack[stack.length - 1] as OpenNode;
  let i = 0;

  while (i < source.length) {
    const open = source.indexOf("<", i);
    const text = source.slice(i, open < 0 ? undefined : open);
    if (stack.length > 1) top().text += decode(text);
    if (open < 0) break;

    if (source.startsWith("<!--", open)) i = skipTo(source, "-->", open + 4);
    else if (source.startsWith("<![CDATA[", open)) {
      i = skipTo(source, "]]>", open + 9);
      top().text += source.slice(open + 9, i - 3);
    } else if (source.startsWith("<?", open)) i = skipTo(source, "?>", open + 2);
    else if (source.startsWith("<!", open)) i = skipDoctype(source, open + 2);
    else {
      const end = tagEnd(source, open + 1);
      if (end < 0) throw new Error("Fichier XML incomplet");
      const body = source.slice(open + 1, end);
      i = end + 1;
      if (body.startsWith("/")) {
        const name = body.slice(1).trim();
        if (stack.length < 2 || top().name !== name) throw new Error(`Balise fermante inattendue : ${name}`);
        stack.pop();
        continue;
      }
      const name = /^[\w:.-]+/.exec(body)?.[0];
      if (!name) throw new Error("Balise XML invalide");
      const node: OpenNode = { name, attributes: readAttributes(body.slice(name.length)), children: [], text: "" };
      top().children.push(node);
      if (!body.endsWith("/")) {
        if (stack.length > MAX_DEPTH) throw new Error("Fichier XML trop imbriqué");
        stack.push(node);
      }
    }
  }

  const first = root.children[0];
  if (stack.length !== 1 || !first || root.children.length !== 1) throw new Error("Fichier XML incomplet");
  return first;
}

export function child(node: XmlNode | undefined, name: string): XmlNode | undefined {
  return node?.children.find((c) => c.name === name);
}

export function children(node: XmlNode | undefined, name: string): XmlNode[] {
  return node?.children.filter((c) => c.name === name) ?? [];
}

/** Texte d'un descendant désigné par son chemin, ou `undefined`. */
export function textAt(node: XmlNode | undefined, ...path: string[]): string | undefined {
  let current = node;
  for (const name of path) current = child(current, name);
  const text = current?.text.replace(/\s+/g, " ").trim();
  return text ? text : undefined;
}

export function numberAt(node: XmlNode | undefined, ...path: string[]): number | undefined {
  const value = Number(textAt(node, ...path) ?? Number.NaN);
  return Number.isFinite(value) ? value : undefined;
}
