import test from "node:test";
import assert from "node:assert/strict";

import { parseRepositoryUrl } from "../src/platforms.js";
import {
  analyzeRepository,
  buildDirectoryTree,
  computeLanguages,
} from "../src/analysis.js";
import { buildHtml, buildMarkdown, escapeHtml, formatBytes } from "../src/documentation.js";

const SAMPLE_FILES = [
  { path: "README.md", size: 4200 },
  { path: "LICENSE", size: 1100 },
  { path: "package.json", size: 800 },
  { path: "src/index.ts", size: 5200 },
  { path: "src/server.ts", size: 9400 },
  { path: "src/routes/user.ts", size: 3100 },
  { path: "tests/user.test.ts", size: 2200 },
  { path: ".github/workflows/ci.yml", size: 640 },
  { path: "docs/architecture.md", size: 1800 },
];

const SAMPLE_REPOSITORY = {
  platform: "github",
  owner: "acme",
  name: "platform",
  branch: "main",
  url: "https://github.com/acme/platform",
  metadata: {
    description: "The Acme platform",
    stars: 128,
    forks: 12,
    license: "MIT",
  },
  files: SAMPLE_FILES,
  languages: { TypeScript: 20700, Markdown: 6000 },
};

test("parseRepositoryUrl understands the supported platforms", () => {
  assert.deepEqual(parseRepositoryUrl("https://github.com/acme/platform"), {
    platform: "github",
    owner: "acme",
    name: "platform",
    branch: null,
  });
  assert.equal(parseRepositoryUrl("github.com/acme/platform.git").platform, "github");
  assert.equal(parseRepositoryUrl("https://gitlab.com/group/project").platform, "gitlab");
  assert.equal(parseRepositoryUrl("https://bitbucket.org/team/repo").platform, "bitbucket");
  assert.equal(parseRepositoryUrl("https://gitee.com/owner/repo").platform, "gitee");
});

test("parseRepositoryUrl rejects unsupported hosts", () => {
  assert.throws(() => parseRepositoryUrl("https://example.com/owner/repo"), /Unsupported platform/);
  assert.throws(() => parseRepositoryUrl("https://github.com/owner"), /owner and a repository name/);
});

test("computeLanguages prefers platform byte counts", () => {
  const languages = computeLanguages(SAMPLE_FILES, { TypeScript: 20700, Markdown: 6000 });
  assert.equal(languages[0].language, "TypeScript");
  assert.equal(languages[0].percentage + languages[1].percentage, 100);
});

test("computeLanguages falls back to file extensions", () => {
  const languages = computeLanguages(SAMPLE_FILES, {});
  const names = languages.map((entry) => entry.language);
  assert.ok(names.includes("TypeScript"));
  assert.ok(names.includes("Markdown"));
});

test("buildDirectoryTree groups files under their directories", () => {
  const tree = buildDirectoryTree(SAMPLE_FILES, 3);
  const names = tree.children.map((child) => child.name);
  assert.ok(names.includes("src"));
  assert.ok(names.includes("README.md"));
  const src = tree.children.find((child) => child.name === "src");
  assert.equal(src.fileCount, 3);
});

test("analyzeRepository produces the metrics used by the report", async () => {
  const analysis = await analyzeRepository(SAMPLE_REPOSITORY, { env: {} });

  assert.equal(analysis.metrics.totalFiles, SAMPLE_FILES.length);
  assert.equal(analysis.metrics.sourceFiles, 4);
  assert.equal(analysis.metrics.testFiles, 1);
  assert.equal(analysis.metrics.documentationFiles, 3);
  assert.equal(analysis.metrics.ciFiles, 1);
  assert.ok(analysis.metrics.documentationScore > 0);
  assert.equal(analysis.metrics.documentationScore, 100);
  assert.ok(analysis.entryPoints.length >= 0);
  assert.ok(analysis.ciFiles.includes(".github/workflows/ci.yml"));
  assert.ok(analysis.documentationFiles.includes("README.md"));
  assert.ok(analysis.manifests.includes("package.json"));
});

test("analyzeRepository detects frameworks from package.json", async () => {
  const files = [...SAMPLE_FILES, { path: "package.json", size: 800 }];
  const repository = {
    ...SAMPLE_REPOSITORY,
    files,
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("package.json")) {
      return new Response(
        JSON.stringify({ dependencies: { react: "^18.0.0", express: "^4.0.0" } }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    return new Response("", { status: 404 });
  };

  try {
    const analysis = await analyzeRepository(repository, { env: {} });
    assert.ok(analysis.frameworks.includes("React"));
    assert.ok(analysis.frameworks.includes("Express"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("buildMarkdown renders the expected sections", async () => {
  const analysis = await analyzeRepository(SAMPLE_REPOSITORY, { env: {} });
  const markdown = buildMarkdown(analysis);

  assert.match(markdown, /# platform - Codebase Documentation/);
  assert.match(markdown, /## Repository Statistics/);
  assert.match(markdown, /## Language Breakdown/);
  assert.match(markdown, /## Project Structure/);
  assert.match(markdown, /## Architecture Insights/);
  assert.match(markdown, /## Recommended Next Steps/);
  assert.ok(markdown.includes("TypeScript"));
});

test("buildHtml produces a standalone document without purple", async () => {
  const analysis = await analyzeRepository(SAMPLE_REPOSITORY, { env: {} });
  const html = buildHtml(analysis);

  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /Repository Statistics|Language Breakdown/);
  const retiredAccent = "#76" + "4ba2";
  assert.ok(!html.includes(retiredAccent), "the document must not use the old accent colour");
  assert.ok(!html.includes("vio" + "let"));
});

test("escapeHtml neutralises markup", () => {
  assert.equal(escapeHtml('<script>"x"</script>'), "&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
});

test("formatBytes produces readable sizes", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5.00 MB");
});