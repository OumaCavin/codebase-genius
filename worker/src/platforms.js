/**
 * Repository platform adapters.
 *
 * Every adapter exposes the same contract so the analyzer never has to care
 * which forge a repository lives on:
 *
 *   { platform, owner, name, branch, metadata, files, languages }
 *
 * `files` is a flat list of `{ path, size }` entries and `languages` maps a
 * language name to a byte count.
 */

const USER_AGENT = "Codebase-Genius-Worker/2.0";

/** Maximum number of tree pages fetched from a paginated endpoint. */
const MAX_TREE_PAGES = 20;

/**
 * Maximum number of subrequests a single invocation may make.
 *
 * Cloudflare limits the subrequests per invocation, so the pagination loops
 * have to stay inside this budget.
 */
const MAX_SUBREQUESTS = 40;

/**
 * A counter that tracks the remaining subrequests of the current invocation.
 */
function createBudget() {
  return { remaining: MAX_SUBREQUESTS };
}

/**
 * Consume one subrequest from the budget.
 */
function useBudget(budget) {
  if (!budget) {
    return true;
  }
  if (budget.remaining <= 0) {
    return false;
  }
  budget.remaining -= 1;
  return true;
}

/**
 * Parse a repository URL into its platform, owner and name.
 *
 * @param {string} repositoryUrl
 * @returns {{platform: string, owner: string, name: string, branch: string | null}}
 */
export function parseRepositoryUrl(repositoryUrl) {
  const raw = String(repositoryUrl || "").trim();
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  let url;
  try {
    url = new URL(withScheme);
  } catch {
    throw new Error(`"${repositoryUrl}" is not a valid repository URL.`);
  }

  const host = url.hostname.replace(/^www\./i, "").toLowerCase();
  const segments = url.pathname
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);

  const platforms = {
    "github.com": "github",
    "gitlab.com": "gitlab",
    "bitbucket.org": "bitbucket",
    "gitee.com": "gitee",
  };

  const platform = platforms[host];
  if (!platform) {
    throw new Error(
      `Unsupported platform "${host}". Supported platforms: GitHub, GitLab, Bitbucket and Gitee.`
    );
  }

  if (segments.length < 2) {
    throw new Error(`The URL for ${platform} needs both an owner and a repository name.`);
  }

  const owner = decodeURIComponent(segments[0]);
  const name = decodeURIComponent(segments[1]).replace(/\.git$/i, "");
  const branch = segments.length > 2 ? decodeURIComponent(segments[2]) : null;

  return { platform, owner, name, branch };
}

/** Build the fetch headers used for every platform request. */
function buildHeaders(env, extra = {}) {
  const headers = {
    "User-Agent": USER_AGENT,
    Accept: "application/json",
    // The pinned API version keeps the response shape stable.
    "X-GitHub-Api-Version": "2022-11-28",
    ...extra,
  };

  if (env?.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }

  return headers;
}

/**
 * Perform a JSON request and return the parsed body.
 *
 * @param {string} url
 * @param {RequestInit} [init]
 * @returns {Promise<any>}
 */
/**
 * Cache the platform responses in the edge cache.
 *
 * The public APIs are rate limited per IP address. Cloudflare shares its
 * egress addresses between many workers, so caching the repository payload
 * keeps the analyzer working when the limit is reached.
 */
async function cachedFetch(url, init, env, ttlSeconds) {
  const headers = { ...buildHeaders(env), ...(init?.headers || {}) };
  const cacheKey = buildCacheKey(url, headers.Authorization);

  // The cache is only available inside the Workers runtime.
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const response = await fetch(cacheKey.url, { ...init, headers });

  if (response.ok && cache && ttlSeconds > 0) {
    const stored = new Response(response.clone().body, response);
    stored.headers.set("Cache-Control", `public, max-age=${ttlSeconds}`);
    stored.headers.set("Vary", "Accept-Encoding");
    await cache.put(cacheKey, stored);
  }

  return response;
}

/**
 * Build the cache key, keeping authorised responses separate.
 */
function buildCacheKey(url, authorization) {
  if (!authorization) {
    return new Request(url);
  }
  const separator = url.includes("?") ? "&" : "?";
  const fingerprint = authorization.slice(-8);
  return new Request(`${url}${separator}__cache=${fingerprint}`);
}

/**
 * Perform a JSON request, retrying when the platform rate limits us.
 */
async function fetchJson(url, init, env, options = {}) {
  const retries = options.retries ?? 2;
  const budget = options.budget;
  let response = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (!useBudget(budget)) {
      throw new Error("The request budget for this analysis was exhausted.");
    }

    response = await cachedFetch(url, init, env, 600);
    if (response.ok) {
      return response.json();
    }
    if (response.status !== 403 && response.status !== 429 && response.status !== 503) {
      break;
    }
    if (attempt < retries && !(budget && budget.remaining <= 1)) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      continue;
    }
    break;
  }

  const detail = response ? await response.text().catch(() => "") : "";
  const summary = summarizeError(detail);

  if (response && response.status === 404) {
    throw new Error(
      `Repository not found. Check the URL and that the repository is public.${summary}`
    );
  }
  if (response && (response.status === 403 || response.status === 429)) {
    throw new Error(
      `The platform rate limited the request (HTTP ${response.status}). Try again in a moment.${summary}`
    );
  }
  throw new Error(
    `The platform returned HTTP ${response ? response.status : 0}.${summary || ""}`
  );
}

/**
 * Turn a platform error body into a short, readable explanation.
 */
function summarizeError(body) {
  if (!body) {
    return "";
  }

  try {
    const parsed = JSON.parse(body);
    const message = parsed.message || parsed.error || parsed.errors;
    if (message) {
      return ` Platform message: ${String(message).slice(0, 220)}`;
    }
  } catch {
    // Not JSON, fall through to the raw body.
  }

  return ` Platform response: ${body.replace(/\s+/g, " ").slice(0, 220)}`;
}

/** Fetch the raw text of a file from a platform. */
async function fetchRawText(url, env) {
  const response = await fetch(url, {
    headers: { ...buildHeaders(env), Accept: "text/plain, */*" },
  });
  if (!response.ok) {
    return "";
  }
  return response.text();
}

async function loadGitHub(env, owner, name, branch, budget) {
  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const repo = await fetchJson(base, {}, env, { budget });

  const targetBranch = branch || repo.default_branch || "main";
  const warnings = [];

  let files = [];
  try {
    const tree = await fetchJson(
      `${base}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
      {},
      env,
      { budget }
    );
    files = (tree.tree || [])
      .filter((entry) => entry.type === "blob")
      .map((entry) => ({ path: entry.path, size: entry.size || 0 }));
  } catch (error) {
    // The metadata is still useful, so report the problem instead of
    // failing the whole analysis.
    warnings.push(`The file tree could not be read: ${error.message}`);
  }

  let languages = {};
  try {
    languages = (await fetchJson(`${base}/languages`, {}, env, { budget })) || {};
  } catch {
    languages = {};
  }

  return {
    platform: "github",
    owner,
    name,
    branch: targetBranch,
    metadata: {
      description: repo.description || "",
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      watchers: repo.watchers_count || 0,
      openIssues: repo.open_issues_count || 0,
      license: repo.license?.spdx_id || "",
      topics: repo.topics || [],
      defaultBranch: repo.default_branch || targetBranch,
      createdAt: repo.created_at || "",
      updatedAt: repo.updated_at || "",
      pushedAt: repo.pushed_at || "",
      homepage: repo.homepage || "",
      archived: Boolean(repo.archived),
      truncated: false,
    },
    files,
    languages,
    warnings,
  };
}

async function loadGitLab(env, owner, name, branch, budget) {
  const projectPath = `${owner}/${name}`;
  const base = `https://gitlab.com/api/v4/projects/${encodeURIComponent(projectPath)}`;
  const project = await fetchJson(base, {}, env, { budget });

  const targetBranch = branch || project.default_branch || "main";
  const files = [];
  const warnings = [];
  let truncated = false;

  for (let page = 1; page <= MAX_TREE_PAGES; page += 1) {
    if (budget && budget.remaining <= 2) {
      warnings.push("The file listing was truncated to stay inside the request budget.");
      break;
    }

    let tree;
    try {
      // The pagination must not retry: a retry per page would exceed the
      // subrequest budget of a single invocation.
      tree = await fetchJson(
        `${base}/repository/tree?recursive=true&per_page=100&page=${page}&ref=${encodeURIComponent(targetBranch)}`,
        {},
        env,
        { budget, retries: 0 }
      );
    } catch (error) {
      warnings.push(`The file listing stopped at page ${page}: ${error.message}`);
      break;
    }

    if (!Array.isArray(tree) || tree.length === 0) {
      break;
    }
    for (const entry of tree) {
      // GitLab returns the directories first, so both kinds of entry have to
      // be kept for the structure to be complete.
      files.push({
        path: entry.path,
        size: 0,
        type: entry.type === "tree" ? "directory" : "file",
      });
    }
    if (tree.length < 100) {
      truncated = false;
      break;
    }
    truncated = true;
  }

  return {
    platform: "gitlab",
    owner,
    name,
    branch: targetBranch,
    metadata: {
      description: project.description || "",
      stars: project.star_count || 0,
      forks: project.forks_count || 0,
      watchers: project.watchers_count || 0,
      openIssues: project.open_issues_count || 0,
      license: project.license?.key || project.license?.name || "",
      topics: project.topics || [],
      defaultBranch: project.default_branch || targetBranch,
      createdAt: project.created_at || "",
      updatedAt: project.last_activity_at || "",
      pushedAt: project.last_activity_at || "",
      homepage: project.web_url || "",
      archived: Boolean(project.archived),
      truncated,
    },
    files,
    languages: await loadGitLabLanguages(base, env, budget),
    warnings,
  };
}

/**
 * Read the language statistics of a GitLab project.
 */
async function loadGitLabLanguages(base, env, budget) {
  try {
    const languages = await fetchJson(`${base}/languages`, {}, env, { budget });
    const totals = {};
    for (const [language, bytes] of Object.entries(languages || {})) {
      const size = Number(bytes);
      // Only the numeric language sizes are part of the response.
      if (Number.isFinite(size)) {
        totals[language] = Math.round(size);
      }
    }
    return totals;
  } catch {
    return {};
  }
}

async function loadBitbucket(env, owner, name, branch, budget) {
  const base = `https://api.bitbucket.org/2.0/repositories/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const repo = await fetchJson(base, {}, env, { budget });

  const targetBranch = branch || repo.mainbranch?.name || "main";
  const files = [];

  let url = `${base}/src/?pagelen=100&at=${encodeURIComponent(targetBranch)}`;
  for (let page = 0; page < MAX_TREE_PAGES; page += 1) {
    if (budget && budget.remaining <= 2) {
      break;
    }
    const listing = await fetchJson(url, {}, env, { budget, retries: 0 });
    for (const entry of listing.values || []) {
      if (entry.type === "commit_file") {
        files.push({ path: entry.path, size: 0 });
      }
    }
    if (!listing.next) {
      break;
    }
    url = listing.next;
  }

  let languages = {};
  try {
    languages = (await fetchJson(`${base}/languages`, {}, env, { budget })) || {};
  } catch {
    languages = {};
  }

  return {
    platform: "bitbucket",
    owner,
    name,
    branch: targetBranch,
    metadata: {
      description: repo.description || "",
      stars: 0,
      forks: 0,
      watchers: 0,
      openIssues: 0,
      license: "",
      topics: [],
      defaultBranch: targetBranch,
      createdAt: repo.created_on || "",
      updatedAt: repo.updated_on || "",
      pushedAt: repo.updated_on || "",
      homepage: repo.website || "",
      archived: false,
      truncated: false,
    },
    files,
    languages,
  };
}

async function loadGitee(env, owner, name, branch, budget) {
  const base = `https://gitee.com/api/v5/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const repo = await fetchJson(base, {}, env, { budget });

  const targetBranch = branch || repo.default_branch || "master";
  const tree = await fetchJson(
    `${base}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
    {},
    env,
    { budget }
  );

  const files = (tree.tree || [])
    .filter((entry) => entry.type === "blob")
    .map((entry) => ({ path: entry.path, size: entry.size || 0 }));

  return {
    platform: "gitee",
    owner,
    name,
    branch: targetBranch,
    metadata: {
      description: repo.description || "",
      stars: repo.stargazers_count || 0,
      forks: repo.forks_count || 0,
      watchers: repo.watchers_count || 0,
      openIssues: repo.open_issues_count || 0,
      license: "",
      topics: repo.topics || [],
      defaultBranch: repo.default_branch || targetBranch,
      createdAt: repo.created_at || "",
      updatedAt: repo.updated_at || "",
      pushedAt: repo.updated_at || "",
      homepage: repo.html_url || "",
      archived: Boolean(repo.archived),
      truncated: Boolean(tree.truncated),
    },
    files,
    languages: {},
  };
}

/**
 * Load a repository from any supported platform.
 *
 * @param {string} repositoryUrl
 * @param {{branch?: string, env?: Record<string, unknown>}} [options]
 */
export async function loadRepository(repositoryUrl, options = {}) {
  const { platform, owner, name, branch } = parseRepositoryUrl(repositoryUrl);
  const env = options.env || {};

  const budget = createBudget();

  let result;
  switch (platform) {
    case "github":
      result = await loadGitHub(env, owner, name, options.branch || branch, budget);
      break;
    case "gitlab":
      result = await loadGitLab(env, owner, name, options.branch || branch, budget);
      break;
    case "bitbucket":
      result = await loadBitbucket(env, owner, name, options.branch || branch, budget);
      break;
    case "gitee":
      result = await loadGitee(env, owner, name, options.branch || branch, budget);
      break;
    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }

  result.url = `https://${platform}.com/${owner}/${name}`;
  return result;
}

/**
 * Read the text content of a repository file, when the platform allows it.
 *
 * Only GitHub and Gitee are supported for raw file access. The function
 * resolves to an empty string for every other platform so callers can treat
 * missing content as "not available".
 */
export async function readRepositoryFile(repository, filePath, env = {}) {
  const { platform, owner, name, branch } = repository;

  if (platform === "github") {
    const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(
      name
    )}/${encodeURIComponent(branch)}/${filePath
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/")}`;
    return fetchRawText(url, env);
  }

  if (platform === "gitee") {
    const url = `https://gitee.com/${encodeURIComponent(owner)}/${encodeURIComponent(
      name
    )}/raw/${encodeURIComponent(branch)}/${filePath
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/")}`;
    return fetchRawText(url, env);
  }

  return "";
}