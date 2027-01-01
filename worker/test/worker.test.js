import test from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";

const GITHUB_TREE = {
  tree: [
    { path: "README.md", type: "blob", size: 200 },
    { path: "src/app.py", type: "blob", size: 900 },
    { path: "src/util.py", type: "blob", size: 400 },
    { path: "tests/test_app.py", type: "blob", size: 300 },
    { path: "src", type: "tree" },
  ],
  truncated: false,
};

const GITHUB_REPO = {
  full_name: "acme/widgets",
  name: "widgets",
  description: "Widget toolkit",
  default_branch: "main",
  stargazers_count: 42,
  forks_count: 7,
  license: { spdx_id: "MIT" },
  topics: ["tools"],
  created_at: "2024-01-01T00:00:00Z",
  updated_at: "2024-06-01T00:00:00Z",
  pushed_at: "2024-06-01T00:00:00Z",
  homepage: "",
  archived: false,
};

/**
 * Replace the global fetch with a stub that answers the GitHub endpoints the
 * worker uses.
 */
function stubGitHub() {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);

    if (target.includes("api.github.com/repos/acme/widgets/git/trees/")) {
      return Response.json(GITHUB_TREE);
    }
    if (target.includes("api.github.com/repos/acme/widgets/languages")) {
      return Response.json({ Python: 1300, Markdown: 200 });
    }
    if (target.includes("api.github.com/repos/acme/widgets")) {
      return Response.json(GITHUB_REPO);
    }
    return new Response("not found", { status: 404 });
  };
  return () => {
    globalThis.fetch = original;
  };
}

function request(path, options = {}) {
  return new Request(`https://codebase-genius.example${path}`, options);
}

test("GET /health reports a healthy service", async () => {
  const response = await worker.fetch(request("/health"), {}, {});
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.equal(payload.status, "healthy");
  assert.equal(payload.success, true);
  assert.equal(payload.mode, "native");
});

test("GET /api/config lists the supported platforms", async () => {
  const response = await worker.fetch(request("/api/config"), {}, {});
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(payload.supported_platforms, ["github", "gitlab", "bitbucket", "gitee"]);
  assert.deepEqual(payload.output_formats, ["markdown", "html"]);
});

test("GET /api/architecture returns the Mermaid diagrams", async () => {
  const response = await worker.fetch(request("/api/architecture"), {}, {});
  const payload = await response.json();

  assert.equal(response.status, 200);
  assert.ok(payload.diagrams.length >= 4);
  for (const diagram of payload.diagrams) {
    assert.match(diagram.source, /^(flowchart|sequenceDiagram|graph)/);
    assert.ok(!diagram.source.includes("```"), "diagrams must not contain code fences");
  }
});

test("POST /api/analyze rejects a missing repository URL", async () => {
  const response = await worker.fetch(
    request("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }),
    {},
    {}
  );

  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.equal(payload.success, false);
  assert.match(payload.error, /repository URL is required/i);
});

test("POST /api/analyze rejects an unsupported platform", async () => {
  const response = await worker.fetch(
    request("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repository_url: "https://example.com/owner/repo" }),
    }),
    {},
    {}
  );

  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.match(payload.error, /Unsupported platform/);
});

test("POST /api/analyze returns a complete report", async () => {
  const restore = stubGitHub();
  try {
    const response = await worker.fetch(
      request("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_url: "https://github.com/acme/widgets" }),
      }),
      {},
      {}
    );

    assert.equal(response.status, 200);
    const payload = await response.json();

    assert.equal(payload.success, true);
    assert.equal(payload.status, "completed");
    assert.ok(payload.workflow_id);
    assert.equal(payload.result.repository.name, "widgets");
    assert.equal(payload.result.metrics.totalFiles, 4);
    assert.ok(payload.result.documentation.markdown.includes("# widgets"));
    assert.ok(payload.result.documentation.html.includes("<!DOCTYPE html>"));
    assert.match(payload.result.download_urls.markdown, /\/api\/download\//);

    const download = await worker.fetch(
      request(`/api/download/${payload.workflow_id}?format=markdown`),
      {},
      {}
    );
    assert.equal(download.status, 200);
    assert.match(download.headers.get("Content-Type"), /text\/markdown/);
    assert.match(download.headers.get("Content-Disposition"), /attachment/);

    const status = await worker.fetch(request(`/api/status/${payload.workflow_id}`), {}, {});
    const statusPayload = await status.json();
    assert.equal(statusPayload.status, "completed");

    const workflows = await worker.fetch(request("/api/workflows"), {}, {});
    const workflowsPayload = await workflows.json();
    assert.ok(workflowsPayload.total_completed >= 1);

    const removed = await worker.fetch(
      request(`/api/workflows/${payload.workflow_id}`, { method: "DELETE" }),
      {},
      {}
    );
    assert.equal(removed.status, 200);
  } finally {
    restore();
  }
});

test("the GitLab listing keeps the directories and reports a truncated tree", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes("/repository/tree")) {
      // Every page is full, so the listing never ends on its own.
      const entries = Array.from({ length: 100 }, (_, index) => ({
        path: `pkg/dir${index}/file${index}.go`,
        type: index % 2 === 0 ? "blob" : "tree",
      }));
      return Response.json(entries);
    }
    if (target.includes("/languages")) {
      return Response.json({ Go: 4096 });
    }
    if (target.includes("gitlab.com/api/v4/projects/team%2Fwidget")) {
      return Response.json({
        id: 7,
        default_branch: "main",
        star_count: 12,
        path_with_namespace: "team/widget",
      });
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const response = await worker.fetch(
      request("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_url: "https://gitlab.com/team/widget" }),
      }),
      {},
      {}
    );

    assert.equal(response.status, 200);
    const payload = await response.json();
    const result = payload.result;

    assert.equal(result.repository.platform, "gitlab");
    assert.ok(result.metrics.totalFiles > 0, "the listing must contain files");
    assert.ok(result.metrics.totalDirectories > 0, "the listing must contain directories");
    assert.equal(result.truncated, true, "a listing that never ends must be marked truncated");
    assert.match(result.documentation.markdown, /partial/i);
    assert.ok(result.languages.some((entry) => entry.language === "Go"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a rate limited file tree still returns a partial report", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes("/git/trees/")) {
      return new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (target.includes("/languages")) {
      return Response.json({ Python: 100 });
    }
    if (target.includes("api.github.com/repos/acme/widgets")) {
      return Response.json(GITHUB_REPO);
    }
    return new Response("not found", { status: 404 });
  };

  try {
    const response = await worker.fetch(
      request("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repository_url: "https://github.com/acme/widgets" }),
      }),
      {},
      {}
    );

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.result.repository.name, "widgets");
    assert.equal(payload.result.file_count, 0);
    assert.ok(payload.result.warnings.length > 0);
    assert.match(payload.result.warnings[0], /file tree could not be read/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("unknown routes return a helpful 404", async () => {
  const response = await worker.fetch(request("/does-not-exist"), {}, {});
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.match(payload.error, /No route matches/);
});