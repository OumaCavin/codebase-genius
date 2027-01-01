#!/usr/bin/env node
/**
 * Export the architecture diagrams as standalone Mermaid files.
 *
 * The `.mmd` files under `docs/architecture/` contain pure Mermaid syntax with
 * no Markdown fences, no headers and no front matter, which is what GitHub
 * renders correctly.
 *
 * Usage:
 *   node scripts/export-diagrams.mjs           write the files
 *   node scripts/export-diagrams.mjs --check   fail if the files are stale
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { ARCHITECTURE_DIAGRAMS } from "../src/diagrams.js";

const here = dirname(fileURLToPath(import.meta.url));
const outputDirectory = join(here, "..", "..", "docs", "architecture");

async function main() {
  const checkOnly = process.argv.includes("--check");
  await mkdir(outputDirectory, { recursive: true });

  const stale = [];

  for (const diagram of ARCHITECTURE_DIAGRAMS) {
    const target = join(outputDirectory, `${diagram.id}.mmd`);
    const contents = `${diagram.source.trim()}\n`;
    let current = null;

    try {
      current = await readFile(target, "utf8");
    } catch {
      current = null;
    }

    if (current === contents) {
      continue;
    }

    if (checkOnly) {
      stale.push(`${diagram.id}.mmd`);
      continue;
    }

    await writeFile(target, contents, "utf8");
    console.log(`wrote ${diagram.id}.mmd`);
  }

  if (stale.length > 0) {
    console.error(`Stale diagram files: ${stale.join(", ")}`);
    console.error("Run `npm run export:diagrams` to regenerate them.");
    process.exitCode = 1;
    return;
  }

  console.log(
    checkOnly ? "All diagram files are up to date." : `Exported ${ARCHITECTURE_DIAGRAMS.length} diagrams.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});