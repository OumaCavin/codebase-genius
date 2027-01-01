/**
 * Repository analysis.
 *
 * Turns the flat file listing returned by a platform adapter into the metrics
 * that drive the generated documentation and the user interface.
 */

import { readRepositoryFile } from "./platforms.js";

/** Maps a file extension to the language it is written in. */
export const LANGUAGE_BY_EXTENSION = {
  ".py": "Python",
  ".pyi": "Python",
  ".ipynb": "Jupyter Notebook",
  ".js": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".jsx": "JavaScript",
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".java": "Java",
  ".kt": "Kotlin",
  ".kts": "Kotlin",
  ".scala": "Scala",
  ".go": "Go",
  ".rs": "Rust",
  ".rb": "Ruby",
  ".php": "PHP",
  ".pl": "Perl",
  ".cs": "C#",
  ".c": "C",
  ".h": "C/C++ Header",
  ".cpp": "C++",
  ".cc": "C++",
  ".hpp": "C++",
  ".swift": "Swift",
  ".m": "Objective-C",
  ".mm": "Objective-C++",
  ".sh": "Shell",
  ".bash": "Shell",
  ".zsh": "Shell",
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".sass": "Sass",
  ".less": "Less",
  ".vue": "Vue",
  ".svelte": "Svelte",
  ".astro": "Astro",
  ".sql": "SQL",
  ".r": "R",
  ".jl": "Julia",
  ".dart": "Dart",
  ".ex": "Elixir",
  ".exs": "Elixir",
  ".hs": "Haskell",
  ".lua": "Lua",
  ".md": "Markdown",
  ".rst": "reStructuredText",
  ".json": "JSON",
  ".yml": "YAML",
  ".yaml": "YAML",
  ".toml": "TOML",
  ".xml": "XML",
  ".txt": "Text",
  ".proto": "Protocol Buffers",
  ".tf": "Terraform",
  ".vue3": "Vue",
};

/**
 * Extensions that hold prose, configuration or data rather than source
 * code. They are excluded from the source file count.
 */
const NON_SOURCE_EXTENSIONS = new Set([
  ".md", ".markdown", ".rst", ".txt", ".text", ".json", ".yml", ".yaml",
  ".toml", ".ini", ".cfg", ".conf", ".xml", ".csv", ".tsv", ".lock",
  ".log", ".env", ".editorconfig", ".gitignore", ".gitattributes",
]);

/** Files that describe how a project is built, run or packaged. */
const MANIFEST_FILES = [
  "package.json",
  "requirements.txt",
  "pyproject.toml",
  "Pipfile",
  "setup.py",
  "setup.cfg",
  "go.mod",
  "Cargo.toml",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "Gemfile",
  "composer.json",
  "mix.exs",
  "pubspec.yaml",
  "Dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
  "Makefile",
  "CMakeLists.txt",
  "Procfile",
  "vercel.json",
  "netlify.toml",
  "wrangler.toml",
  "serverless.yml",
];

/** Files that usually start an application. */
const ENTRY_POINT_FILES = [
  "main.py",
  "app.py",
  "__main__.py",
  "manage.py",
  "wsgi.py",
  "asgi.py",
  "server.py",
  "cli.py",
  "index.js",
  "index.ts",
  "server.js",
  "server.ts",
  "main.js",
  "main.ts",
  "main.go",
  "main.rs",
  "Program.cs",
  "main.c",
  "main.cpp",
  "application.rb",
  "artisan",
];

/** Known dependency names mapped to the framework or library they indicate. */
const KNOWN_DEPENDENCIES = {
  react: "React",
  "react-dom": "React",
  next: "Next.js",
  vue: "Vue",
  nuxt: "Nuxt",
  svelte: "Svelte",
  "@sveltejs/kit": "SvelteKit",
  "@angular/core": "Angular",
  astro: "Astro",
  express: "Express",
  fastify: "Fastify",
  "@nestjs/core": "NestJS",
  koa: "Koa",
  hapi: "hapi",
  django: "Django",
  flask: "Flask",
  fastapi: "FastAPI",
  starlette: "Starlette",
  "uvicorn": "Uvicorn",
  gunicorn: "Gunicorn",
  tornado: "Tornado",
  streamlit: "Streamlit",
  gradio: "Gradio",
  sqlalchemy: "SQLAlchemy",
  alembic: "Alembic",
  celery: "Celery",
  redis: "Redis",
  pymongo: "MongoDB",
  psycopg2: "PostgreSQL",
  "psycopg2-binary": "PostgreSQL",
  mysqlclient: "MySQL",
  pandas: "Pandas",
  numpy: "NumPy",
  scipy: "SciPy",
  matplotlib: "Matplotlib",
  plotly: "Plotly",
  "scikit-learn": "scikit-learn",
  torch: "PyTorch",
  tensorflow: "TensorFlow",
  transformers: "Transformers",
  langchain: "LangChain",
  openai: "OpenAI SDK",
  anthropic: "Anthropic SDK",
  pytest: "pytest",
  unittest2: "unittest",
  celerybeat: "Celery Beat",
  typer: "Typer",
  click: "Click",
  pydantic: "Pydantic",
  requests: "Requests",
  httpx: "HTTPX",
  aiohttp: "aiohttp",
  boto3: "AWS SDK",
  firebase: "Firebase",
  graphql: "GraphQL",
  prisma: "Prisma",
  mongoose: "Mongoose",
  "socket.io": "Socket.IO",
  jest: "Jest",
  vitest: "Vitest",
  mocha: "Mocha",
  cypress: "Cypress",
  playwright: "Playwright",
  webpack: "Webpack",
  vite: "Vite",
  rollup: "Rollup",
  esbuild: "esbuild",
  tailwindcss: "Tailwind CSS",
  "styled-components": "styled-components",
  eslint: "ESLint",
  prettier: "Prettier",
  mypy: "mypy",
  typescript: "TypeScript",
  redux: "Redux",
  zustand: "Zustand",
  recoil: "Recoil",
  tanstack: "TanStack Query",
  chakraui: "Chakra UI",
  mui: "Material UI",
  antd: "Ant Design",
};

/** Directory and file patterns that identify continuous integration. */
const CI_PATTERNS = [
  /\.github\/workflows\/[^/]+\.ya?ml$/i,
  /^\.gitlab-ci\.ya?ml$/i,
  /^\.circleci\/config\.ya?ml$/i,
  /^\.travis\.ya?ml$/i,
  /^Jenkinsfile$/i,
  /^azure-pipelines\.ya?ml$/i,
  /^\.gitlab\/[^/]+\.ya?ml$/i,
];

const TEST_PATTERNS = [
  /(^|\/)(tests?|__tests__|spec|specs)\//i,
  /(^|\/)(test_[^/]+|[^/]+_test)\.[a-z]+$/i,
  /\.(test|spec)\.[a-z]+$/i,
];

const DOC_PATTERNS = [
  /^readme(\.[a-z]+)?$/i,
  /^changelog(\.[a-z]+)?$/i,
  /^contributing(\.[a-z]+)?$/i,
  /^license(\.[a-z]+)?$/i,
  /(^|\/)docs?\//i,
];

/**
 * Return the lower-case extension of a path, or an empty string.
 */
function extensionOf(path) {
  const name = path.split("/").pop() || "";
  const index = name.lastIndexOf(".");
  if (index <= 0) {
    return "";
  }
  return name.slice(index).toLowerCase();
}

/**
 * Return the final path segment of a path.
 */
function baseName(path) {
  return path.split("/").pop() || path;
}

/**
 * Build a nested directory tree from a flat list of file paths.
 *
 * @param {Array<{path: string, size: number}>} files
 * @param {number} maxDepth
 */
export function buildDirectoryTree(files, maxDepth = 3) {
  const root = { name: "", path: "", type: "directory", children: [], fileCount: 0, size: 0 };

  for (const file of files) {
    const segments = file.path.split("/");
    let node = root;
    root.fileCount += 1;
    root.size += file.size || 0;

    segments.forEach((segment, index) => {
      const isLeaf = index === segments.length - 1;
      const path = segments.slice(0, index + 1).join("/");

      if (isLeaf && file.type === "directory") {
        node.children.push({
          name: segment,
          path,
          type: "directory",
          children: [],
          fileCount: 0,
          size: 0,
        });
        return;
      }

      if (isLeaf) {
        node.children.push({
          name: segment,
          path,
          type: "file",
          language: LANGUAGE_BY_EXTENSION[extensionOf(segment)] || "",
          children: [],
          fileCount: 1,
          size: file.size || 0,
        });
        return;
      }

      let child = node.children.find((entry) => entry.type === "directory" && entry.name === segment);
      if (!child) {
        child = {
          name: segment,
          path,
          type: "directory",
          children: [],
          fileCount: 0,
          size: 0,
        };
        node.children.push(child);
      }
      child.fileCount += 1;
      child.size += file.size || 0;
      node = child;
    });
  }

  return pruneTree(root, maxDepth);
}

/**
 * Limit the tree depth and order directories before files.
 */
function pruneTree(node, maxDepth) {
  if (node.type !== "directory") {
    return node;
  }

  node.children.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === "directory" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  if (node.children.length) {
    node.children = node.children.map((child) => pruneTree(child, maxDepth - 1));
  }

  if (node.path.split("/").length >= maxDepth) {
    node.children = node.children.filter((child) => child.type === "directory");
  }

  return node;
}

/**
 * Compute the language distribution of a repository.
 *
 * Platform supplied byte counts are preferred because they are exact. When a
 * platform does not provide them the file extension is used instead.
 */
export function computeLanguages(files, platformLanguages = {}) {
  const totals = new Map();

  const entries = Object.entries(platformLanguages || {});
  if (entries.length > 0) {
    for (const [language, bytes] of entries) {
      totals.set(language, Number(bytes) || 0);
    }
  } else {
    for (const file of files) {
      if (file.type === "directory") {
        continue;
      }
      const language = LANGUAGE_BY_EXTENSION[extensionOf(file.path)];
      if (!language) {
        continue;
      }
      totals.set(language, (totals.get(language) || 0) + (file.size || 1));
    }
  }

  const grandTotal = [...totals.values()].reduce((sum, value) => sum + value, 0) || 1;

  return [...totals.entries()]
    .map(([language, bytes]) => ({
      language,
      bytes,
      percentage: Math.round((bytes / grandTotal) * 1000) / 10,
    }))
    .sort((a, b) => b.bytes - a.bytes);
}

/**
 * Extract dependency names from a manifest file.
 */
function extractDependencies(fileName, content) {
  const names = [];

  if (fileName === "package.json") {
    try {
      const parsed = JSON.parse(content);
      for (const group of ["dependencies", "devDependencies", "peerDependencies"]) {
        for (const name of Object.keys(parsed[group] || {})) {
          names.push(name);
        }
      }
    } catch {
      return names;
    }
    return names;
  }

  if (fileName === "requirements.txt" || fileName === "requirements-dev.txt") {
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("-")) {
        continue;
      }
      const match = trimmed.match(/^([A-Za-z0-9._-]+)/);
      if (match) {
        names.push(match[1].toLowerCase());
      }
    }
    return names;
  }

  if (fileName === "pyproject.toml") {
    const matches = content.match(/["']([A-Za-z0-9._-]+)\s*[><=!~]/g) || [];
    for (const match of matches) {
      names.push(match.replace(/["']/g, "").split(/[><=!~]/)[0].toLowerCase());
    }
    return names;
  }

  if (fileName === "go.mod") {
    const matches = content.match(/^\s*([\w./-]+)\s+v[\d.]/gm) || [];
    for (const match of matches) {
      names.push(match.trim().split(/\s+/)[0].toLowerCase());
    }
    return names;
  }

  if (fileName === "Cargo.toml") {
    const section = content.split("[dependencies]")[1];
    if (section) {
      const block = section.split("\n[")[0];
      for (const line of block.split("\n")) {
        const match = line.match(/^([A-Za-z0-9_-]+)\s*=/);
        if (match) {
          names.push(match[1].toLowerCase());
        }
      }
    }
    return names;
  }

  return names;
}

/**
 * Analyse a repository and return the metrics used for documentation.
 *
 * @param {object} repository Repository payload from a platform adapter.
 * @param {{env?: Record<string, unknown>}} [options]
 */
export async function analyzeRepository(repository, options = {}) {
  const env = options.env || {};
  const files = repository.files || [];
  const paths = files.map((file) => file.path);

  const languages = computeLanguages(files, repository.languages);

  const fileEntries = files.filter((file) => file.type !== "directory");
  const directoryEntries = files.filter((file) => file.type === "directory");

  const sourceFiles = fileEntries.filter((file) => {
    const extension = extensionOf(file.path);
    return Boolean(LANGUAGE_BY_EXTENSION[extension]) && !NON_SOURCE_EXTENSIONS.has(extension);
  });
  const totalSize = fileEntries.reduce((sum, file) => sum + (file.size || 0), 0);

  const filePaths = fileEntries.map((file) => file.path);
  const testFiles = filePaths.filter((path) => TEST_PATTERNS.some((pattern) => pattern.test(path)));
  const docFiles = filePaths.filter((path) => DOC_PATTERNS.some((pattern) => pattern.test(path)));
  const ciFiles = filePaths.filter((path) => CI_PATTERNS.some((pattern) => pattern.test(path)));

  const manifests = paths.filter((path) => MANIFEST_FILES.includes(baseName(path)));
  const entryPoints = paths.filter((path) => {
    const name = baseName(path);
    if (ENTRY_POINT_FILES.includes(name)) {
      return true;
    }
    return /(^|\/)src\/main\.[a-z]+$/i.test(path) || /(^|\/)cmd\/[^/]+\/main\.go$/i.test(path);
  });

  const dependencyNames = new Set();
  for (const manifest of manifests.slice(0, 12)) {
    const content = await readRepositoryFile(repository, manifest, env);
    if (!content) {
      continue;
    }
    for (const dependency of extractDependencies(baseName(manifest), content)) {
      dependencyNames.add(dependency);
    }
  }

  const frameworks = [...dependencyNames]
    .map((name) => KNOWN_DEPENDENCIES[name])
    .filter(Boolean)
    .filter((name, index, list) => list.indexOf(name) === index)
    .sort();

  const topLevelDirectories = [
    ...new Set(
      [...filePaths, ...directoryEntries.map((entry) => entry.path)]
        .map((path) => path.split("/")[0])
        .filter((segment) => !segment.includes("."))
    ),
  ].sort();

  const documentationScore = scoreDocumentation({
    totalFiles: files.length,
    docFiles: docFiles.length,
    testFiles: testFiles.length,
    ciFiles: ciFiles.length,
    hasReadme: paths.some((path) => /^readme/i.test(baseName(path))),
    hasLicense: paths.some((path) => /^licen[cs]e/i.test(baseName(path))),
    manifests,
  });

  const complexity = estimateComplexity({ sourceFiles, totalSize, manifests });

  return {
    platform: repository.platform,
    owner: repository.owner,
    name: repository.name,
    branch: repository.branch,
    url: repository.url,
    metadata: repository.metadata || {},
    metrics: {
      totalFiles: fileEntries.length,
      totalDirectories: directoryEntries.length,
      sourceFiles: sourceFiles.length,
      testFiles: testFiles.length,
      documentationFiles: docFiles.length,
      ciFiles: ciFiles.length,
      totalSize,
      averageFileSize: sourceFiles.length ? Math.round(totalSize / sourceFiles.length) : 0,
      languages: languages.length,
      topLevelDirectories: topLevelDirectories.length,
      testRatio: files.length ? Math.round((testFiles.length / files.length) * 1000) / 10 : 0,
      documentationRatio: files.length ? Math.round((docFiles.length / files.length) * 1000) / 10 : 0,
      documentationScore,
      complexity,
    },
    languages,
    manifests,
    entryPoints,
    ciFiles,
    truncated: Boolean((repository.metadata || {}).truncated),
    testFiles: testFiles.slice(0, 40),
    documentationFiles: docFiles.slice(0, 40),
    frameworks,
    dependencies: [...dependencyNames].sort(),
    topLevelDirectories,
    warnings: repository.warnings || [],
    directoryTree: buildDirectoryTree(files, 3),
    files: files.slice(0, 400),
    fileCount: files.length,
  };
}

/**
 * Score the documentation posture of a repository from zero to one hundred.
 */
function scoreDocumentation({
  totalFiles,
  docFiles,
  testFiles,
  ciFiles,
  hasReadme,
  hasLicense,
  manifests,
}) {
  let score = 0;

  if (hasReadme) score += 20;
  if (docFiles >= 3) score += 15;
  else if (docFiles > 0) score += 8;
  if (hasLicense) score += 10;
  if (ciFiles > 0) score += 15;
  if (testFiles > 0) score += 15;
  if (manifests.length > 0) score += 10;
  if (totalFiles > 0 && docFiles / totalFiles > 0.02) score += 15;

  return Math.min(100, score);
}

/**
 * Produce a coarse complexity indicator for the repository.
 */
function estimateComplexity({ sourceFiles, totalSize, manifests }) {
  const averageSize = sourceFiles.length ? totalSize / sourceFiles.length : 0;

  if (averageSize > 40000 || sourceFiles.length > 800) {
    return { level: "high", score: Math.min(100, 60 + Math.round(averageSize / 1000)) };
  }
  if (averageSize > 12000 || sourceFiles.length > 250) {
    return { level: "moderate", score: 45 };
  }
  if (sourceFiles.length === 0) {
    return { level: "minimal", score: manifests.length ? 20 : 5 };
  }
  return { level: "low", score: 25 };
}