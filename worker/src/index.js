/**
 * Codebase Genius - Cloudflare Worker entry point.
 *
 * Serves the analysis API and the static single page interface. The worker
 * runs the analyzer natively, and can optionally forward analysis requests to
 * the Python backend through the `API_BASE_URL` variable.
 */

import { loadRepository, parseRepositoryUrl } from "./platforms.js";
import { analyzeRepository } from "./analysis.js";
import { buildHtml, buildMarkdown } from "./documentation.js";
import { ARCHITECTURE_DIAGRAMS } from "./diagrams.js";

export { WorkflowStore } from "./workflow-store.js";

const SERVICE_NAME = "codebase-genius-api";
const SERVICE_VERSION = "2.1.0";

/**
 * Best effort in-memory workflow store.
 *
 * Worker isolates are ephemeral, so this cache only survives while the same
 * isolate stays warm. The API is designed so that clients never depend on
 * it: the analysis result is returned in full by `POST /api/analyze`.
 */
const workflows = new Map();

/** Maximum number of workflows kept in the in-memory cache. */
const MAX_CACHED_WORKFLOWS = 25;

/**
 * Build a JSON response with the standard headers.
 */
function json(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

/**
 * Build an error response with a consistent shape.
 */
function errorResponse(message, status = 400, details = null) {
  return json({ success: false, error: message, details, timestamp: new Date().toISOString() }, status);
}

/**
 * Store a workflow in the in-memory cache, evicting the oldest entry when
 * the cache grows too large.
 */
function rememberWorkflow(workflow) {
  workflows.set(workflow.workflow_id, workflow);
  while (workflows.size > MAX_CACHED_WORKFLOWS) {
    const oldest = workflows.keys().next().value;
    workflows.delete(oldest);
  }
}

/**
 * Reduce a workflow to the payload that is stored durably.
 */
function serializeWorkflow(workflow) {
  const analysis = workflow.analysis || {};
  return {
    workflow_id: workflow.workflow_id,
    status: workflow.status,
    progress: workflow.progress ?? 0,
    current_step: workflow.current_step,
    repository_url: workflow.repository_url,
    platform: workflow.platform || analysis.platform || "",
    branch: workflow.branch || analysis.branch || "",
    created_at: workflow.created_at,
    completed_at: workflow.completed_at || "",
    duration_ms: workflow.duration_ms ?? 0,
    error_message: workflow.error_message || null,
    analysis: {
      name: analysis.name || "",
      url: analysis.url || "",
      platform: analysis.platform || "",
      owner: analysis.owner || "",
      branch: analysis.branch || "",
      metrics: analysis.metrics || {},
      metadata: analysis.metadata || {},
      languages: analysis.languages || [],
      frameworks: analysis.frameworks || [],
    },
    formats: workflow.formats || { markdown: "", html: "" },
    warnings: analysis.warnings || [],
  };
}

/**
 * Persist a workflow in the durable object.
 *
 * The in-memory cache always holds the workflow as well, so a missing or
 * failing durable object only removes the cross request guarantee.
 */
async function persistWorkflow(env, workflow) {
  rememberWorkflow(workflow);

  const namespace = env?.WORKFLOW_STORE;
  if (!namespace) {
    return false;
  }

  try {
    const stub = namespace.get(namespace.idFromName(workflow.workflow_id));
    await stub.fetch(`https://workflow.internal/${workflow.workflow_id}`, {
      method: "PUT",
      body: JSON.stringify(serializeWorkflow(workflow)),
    });
    return true;
  } catch (error) {
    console.warn("The durable workflow store is unavailable:", error?.message);
    return false;
  }
}

/**
 * Read a workflow from the durable object, falling back to the cache.
 */
async function readWorkflow(env, workflowId) {
  const namespace = env?.WORKFLOW_STORE;

  if (namespace) {
    try {
      const stub = namespace.get(namespace.idFromName(workflowId));
      const response = await stub.fetch(`https://workflow.internal/${workflowId}`);
      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      console.warn("The durable workflow store is unavailable:", error?.message);
    }
  }

  return workflows.get(workflowId) || null;
}

/**
 * Remove a workflow from the durable object and the cache.
 */
async function removeWorkflow(env, workflowId) {
  workflows.delete(workflowId);

  const namespace = env?.WORKFLOW_STORE;
  if (!namespace) {
    return false;
  }

  try {
    const stub = namespace.get(namespace.idFromName(workflowId));
    await stub.fetch(`https://workflow.internal/${workflowId}`, { method: "DELETE" });
    return true;
  } catch (error) {
    console.warn("The durable workflow store is unavailable:", error?.message);
    return false;
  }
}

/**
 * Forward a request to the Python backend when one is configured.
 */
async function proxyToBackend(request, env, path) {
  const base = (env.API_BASE_URL || "").replace(/\/$/, "");
  if (!base) {
    return null;
  }

  const url = new URL(path, base);
  const headers = new Headers(request.headers);
  headers.delete("host");

  const response = await fetch(url, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
  });

  const body = await response.text();
  return new Response(body, {
    status: response.status,
    headers: {
      "Content-Type": response.headers.get("Content-Type") || "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

/**
 * Run the analysis pipeline for a repository URL.
 */
async function runAnalysis(repositoryUrl, options, env) {
  const repository = await loadRepository(repositoryUrl, { branch: options.branch, env });
  const analysis = await analyzeRepository(repository, { env });

  const markdown = buildMarkdown(analysis);
  const html = buildHtml(analysis);

  return { analysis, markdown, html };
}

/**
 * Handle `POST /api/analyze`.
 */
async function handleAnalyze(request, env) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return errorResponse("The request body must be valid JSON.");
  }

  const repositoryUrl = String(payload.repository_url || payload.url || "").trim();
  if (!repositoryUrl) {
    return errorResponse("A repository URL is required.");
  }

  // Fail fast on an unsupported URL before doing any network work.
  try {
    parseRepositoryUrl(repositoryUrl);
  } catch (parseError) {
    return errorResponse(parseError.message, 400);
  }

  const options = {
    branch: payload.branch ? String(payload.branch).trim() : null,
    depth: payload.depth || "standard",
  };

  const workflowId = crypto.randomUUID();
  const startedAt = Date.now();

  const proxied = await proxyToBackend(request, env, "/api/analyze");
  if (proxied) {
    return proxied;
  }

  try {
    const { analysis, markdown, html } = await runAnalysis(repositoryUrl, options, env);

    const workflow = {
      workflow_id: workflowId,
      status: "completed",
      progress: 1,
      current_step: "Documentation generated",
      repository_url: repositoryUrl,
      platform: analysis.platform,
      branch: analysis.branch,
      created_at: new Date(startedAt).toISOString(),
      completed_at: new Date().toISOString(),
      duration_ms: Date.now() - startedAt,
      analysis,
      formats: { markdown, html },
    };
    await persistWorkflow(env, workflow);

    return json({
      success: true,
      workflow_id: workflowId,
      status: "completed",
      message: `Documentation generated for ${analysis.name}.`,
      mode: "full",
      estimated_completion: 0,
      result: {
        repository: {
          url: analysis.url,
          platform: analysis.platform,
          owner: analysis.owner,
          name: analysis.name,
          branch: analysis.branch,
          metadata: analysis.metadata,
        },
        metrics: analysis.metrics,
        truncated: analysis.truncated,
        warnings: analysis.warnings,
        languages: analysis.languages,
        frameworks: analysis.frameworks,
        entry_points: analysis.entryPoints,
        manifests: analysis.manifests,
        ci_files: analysis.ciFiles,
        top_level_directories: analysis.topLevelDirectories,
        directory_tree: analysis.directoryTree,
        files: analysis.files,
        file_count: analysis.fileCount,
        documentation: { markdown, html },
        download_urls: {
          markdown: `/api/download/${workflowId}?format=markdown`,
          html: `/api/download/${workflowId}?format=html`,
        },
      },
      timestamp: new Date().toISOString(),
    });
  } catch (analysisError) {
    const message = analysisError instanceof Error ? analysisError.message : String(analysisError);
    const workflow = {
      workflow_id: workflowId,
      status: "failed",
      progress: 0,
      current_step: "Analysis failed",
      repository_url: repositoryUrl,
      error_message: message,
      created_at: new Date(startedAt).toISOString(),
      completed_at: new Date().toISOString(),
    };
    await persistWorkflow(env, workflow);
    return errorResponse(message, 502);
  }
}

/**
 * Handle `GET /api/download/:id`.
 */
async function handleDownload(request, env, workflowId, url) {
  const proxied = await proxyToBackend(request, env, `/api/download/${workflowId}`);
  if (proxied) {
    return proxied;
  }

  const workflow = await readWorkflow(env, workflowId);
  if (!workflow || workflow.status !== "completed") {
    return errorResponse("Workflow not found or not completed.", 404);
  }

  const format = (url.searchParams.get("format") || "markdown").toLowerCase();
  const safeName = `${workflow.analysis.name.replace(/[^A-Za-z0-9._-]+/g, "-")}-documentation`;

  if (format === "html") {
    return new Response(workflow.formats.html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName}.html"`,
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  return new Response(workflow.formats.markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName}.md"`,
      "Access-Control-Allow-Origin": "*",
    },
  });
}

/**
 * The Worker entry point.
 */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
        },
      });
    }

    try {
      if (path === "/health" || path === "/api/health") {
        return json({
          success: true,
          status: "healthy",
          service: SERVICE_NAME,
          version: SERVICE_VERSION,
          mode: env.API_BASE_URL ? "upstream" : "native",
          timestamp: new Date().toISOString(),
        });
      }

      if (path === "/api/config" && request.method === "GET") {
        return json({
          success: true,
          supported_platforms: ["github", "gitlab", "bitbucket", "gitee"],
          output_formats: ["markdown", "html"],
          analysis_depths: ["quick", "standard", "deep"],
          modes: ["auto", "quick", "full"],
          agents_available: true,
          current_mode: env.API_BASE_URL ? "upstream" : "native",
          upstream_configured: Boolean(env.API_BASE_URL),
          version: SERVICE_VERSION,
          timestamp: new Date().toISOString(),
        });
      }

      if (path === "/api/architecture" && request.method === "GET") {
        return json({
          success: true,
          diagrams: ARCHITECTURE_DIAGRAMS,
          timestamp: new Date().toISOString(),
        });
      }

      if (path === "/api/analyze" && request.method === "POST") {
        return handleAnalyze(request, env);
      }

      const statusMatch = path.match(/^\/api\/status\/([^/]+)$/);
      if (statusMatch && request.method === "GET") {
        const workflowId = statusMatch[1];
        const proxied = await proxyToBackend(request, env, path);
        if (proxied) {
          return proxied;
        }
        const workflow = await readWorkflow(env, workflowId);
        if (!workflow) {
          return errorResponse("Workflow not found.", 404);
        }
        return json({
          success: true,
          workflow_id: workflow.workflow_id,
          status: workflow.status,
          progress: workflow.progress ?? 0,
          current_step: workflow.current_step,
          repository_url: workflow.repository_url,
          error_message: workflow.error_message || null,
          timestamp: new Date().toISOString(),
        });
      }

      const downloadMatch = path.match(/^\/api\/download\/([^/]+)$/);
      if (downloadMatch && request.method === "GET") {
        return handleDownload(request, env, downloadMatch[1], url);
      }

      if (path === "/api/workflows" && request.method === "GET") {
        return json({
          success: true,
          total_active: 0,
          total_completed: workflows.size,
          workflows: [...workflows.values()].map((workflow) => ({
            workflow_id: workflow.workflow_id,
            status: workflow.status,
            repository_url: workflow.repository_url,
            created_at: workflow.created_at,
            completed_at: workflow.completed_at,
          })),
        });
      }

      const workflowMatch = path.match(/^\/api\/workflows\/([^/]+)$/);
      if (workflowMatch && request.method === "DELETE") {
        const workflowId = workflowMatch[1];
        const existed = Boolean(await readWorkflow(env, workflowId));
        await removeWorkflow(env, workflowId);
        return json({
          success: existed,
          message: existed ? "Workflow deleted." : "Workflow not found.",
        });
      }

      return errorResponse(`No route matches ${request.method} ${path}.`, 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return errorResponse("Unexpected worker error.", 500, message);
    }
  },
};