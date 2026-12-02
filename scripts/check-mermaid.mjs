#!/usr/bin/env node
// Parses every ```mermaid block in docs/ and the README with the real Mermaid parser. Exit 1 on any error.
// CI runs this; locally: pnpm diagrams:check
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const root = fileURLToPath(new URL("..", import.meta.url));
const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
for (const k of ["window", "document", "navigator", "DOMParser", "Element", "HTMLElement", "SVGElement", "Node"]) {
  if (!(k in globalThis)) Object.defineProperty(globalThis, k, { value: k === "window" ? dom.window : dom.window[k], configurable: true });
}
const { default: mermaid } = await import("mermaid");
mermaid.initialize({ startOnLoad: false, securityLevel: "strict" });

function* mdFiles(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* mdFiles(p);
    else if (p.endsWith(".md")) yield p;
  }
}

const files = [...mdFiles(join(root, "docs")), join(root, "README.md")];
let blocks = 0;
let failed = 0;
for (const f of files) {
  const text = readFileSync(f, "utf8");
  for (const m of text.matchAll(/```mermaid\n([\s\S]*?)```/g)) {
    blocks++;
    const line = text.slice(0, m.index).split("\n").length;
    try {
      await mermaid.parse(m[1]);
    } catch (e) {
      failed++;
      console.error(`✗ ${relative(root, f)}:${line}\n  ${String(e?.message ?? e).split("\n").slice(0, 4).join("\n  ")}`);
    }
  }
}
console.log(`${blocks - failed}/${blocks} mermaid diagrams parse`);
if (failed || blocks === 0) process.exit(1);
