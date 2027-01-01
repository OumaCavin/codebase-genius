/**
 * Codebase Genius - browser application.
 *
 * Handles form submission, result rendering, downloads and the architecture
 * diagrams. No build step and no framework, so the interface loads instantly
 * from the edge cache.
 */

(function () {
  "use strict";

  const MERMAID_CDN = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
  const EXAMPLES = [
    "https://github.com/OumaCavin/codebase-genius",
    "https://github.com/pallets/click",
    "https://github.com/psf/requests",
  ];

  const state = {
    result: null,
    markdown: "",
    html: "",
    mermaid: null,
  };

  const el = {
    status: document.getElementById("api-status"),
    form: document.getElementById("analyzer-form"),
    url: document.getElementById("repo-url"),
    urlError: document.getElementById("repo-url-error"),
    branch: document.getElementById("repo-branch"),
    depth: document.getElementById("repo-depth"),
    button: document.getElementById("analyze-button"),
    exampleButton: document.getElementById("example-button"),
    progressPanel: document.getElementById("progress-panel"),
    progressBar: document.getElementById("progress-bar"),
    progressText: document.getElementById("progress-text"),
    alert: document.getElementById("analyzer-alert"),
    results: document.getElementById("results"),
    resultTitle: document.getElementById("result-title"),
    resultSubtitle: document.getElementById("result-subtitle"),
    tiles: document.getElementById("result-tiles"),
    downloadMarkdown: document.getElementById("download-markdown"),
    downloadHtml: document.getElementById("download-html"),
    copyMarkdown: document.getElementById("copy-markdown"),
    diagramGrid: document.getElementById("diagram-grid"),
    diagramStatus: document.getElementById("diagram-status"),
  };

  const panels = {
    overview: document.getElementById("panel-overview"),
    structure: document.getElementById("panel-structure"),
    languages: document.getElementById("panel-languages"),
    stack: document.getElementById("panel-stack"),
    report: document.getElementById("panel-report"),
  };

  /* ------------------------------------------------------------ helpers */

  function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return value + " B";
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KB";
    return (value / (1024 * 1024)).toFixed(2) + " MB";
  }

  function showAlert(message, tone) {
    el.alert.textContent = message;
    el.alert.dataset.tone = tone || "error";
    el.alert.hidden = false;
  }

  function clearAlert() {
    el.alert.hidden = true;
    el.alert.textContent = "";
  }

  function setBusy(busy) {
    el.button.disabled = busy;
    el.button.classList.toggle("is-busy", busy);
    el.button.querySelector(".button-label").textContent = busy ? "Analysing" : "Analyse repository";
  }

  function setProgress(percent, text) {
    el.progressPanel.hidden = false;
    el.progressBar.style.width = Math.max(4, Math.min(100, percent)) + "%";
    el.progressText.textContent = text;
  }

  function validateUrl(value) {
    if (!value) {
      return "Enter a repository URL to continue.";
    }
    const pattern = /^(https?:\/\/)?([\w.-]+\.[a-z]{2,})(\/[\w.\-/]*)?\/?$/i;
    if (!pattern.test(value)) {
      return "That does not look like a repository URL.";
    }
    if (!/github\.com|gitlab\.com|bitbucket\.org|gitee\.com/i.test(value)) {
      return "Only GitHub, GitLab, Bitbucket and Gitee repositories are supported.";
    }
    return "";
  }

  function downloadFile(content, fileName, type) {
    const blob = new Blob([content], { type: type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /* ------------------------------------------------------- service state */

  async function checkService() {
    try {
      const response = await fetch("/health", { headers: { Accept: "application/json" } });
      if (!response.ok) {
        throw new Error("unreachable");
      }
      const payload = await response.json();
      el.status.dataset.state = "online";
      el.status.querySelector(".status-text").textContent =
        "Service online - v" + (payload.version || "1.0.0");
    } catch (error) {
      el.status.dataset.state = "offline";
      el.status.querySelector(".status-text").textContent = "Service unavailable";
    }
  }

  /* ------------------------------------------------------------ analysis */

  async function submitAnalysis(event) {
    event.preventDefault();
    clearAlert();

    const url = el.url.value.trim();
    const error = validateUrl(url);
    if (error) {
      el.urlError.textContent = error;
      el.url.setAttribute("aria-invalid", "true");
      el.url.focus();
      return;
    }
    el.urlError.textContent = "";
    el.url.removeAttribute("aria-invalid");

    setBusy(true);
    setProgress(12, "Contacting the repository host");
    el.progressText.textContent = "Contacting the repository host";

    const body = {
      repository_url: url,
      branch: el.branch.value.trim() || null,
      depth: el.depth.value,
    };

    try {
      const steps = [
        [30, "Fetching the repository tree"],
        [55, "Measuring the codebase"],
        [78, "Deriving architecture insights"],
        [92, "Rendering the documentation"],
      ];
      let step = 0;
      const ticker = setInterval(function () {
        if (step < steps.length) {
          el.progressBar.style.width = steps[step][0] + "%";
          el.progressText.textContent = steps[step][1];
          step += 1;
        }
      }, 900);

      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      clearInterval(ticker);

      let payload;
      try {
        payload = await response.json();
      } catch (parseError) {
        throw new Error("The service returned an unreadable response.");
      }

      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "The analysis could not be completed.");
      }

      setProgress(100, "Analysis complete");
      renderResult(payload);
      showAlert("Analysis complete. The report is ready below.", "success");
    } catch (error) {
      el.progressPanel.hidden = true;
      showAlert(error.message || "The analysis could not be completed.", "error");
    } finally {
      setBusy(false);
    }
  }

  /* ------------------------------------------------------------- render */

  function renderResult(payload) {
    const result = payload.result;
    const metrics = result.metrics || {};
    const repository = result.repository || {};

    state.result = result;
    state.markdown = (result.documentation && result.documentation.markdown) || "";
    state.html = (result.documentation && result.documentation.html) || "";

    el.resultTitle.textContent = repository.name || "Analysis results";
    el.resultSubtitle.textContent =
      (repository.platform || "") +
      (repository.branch ? " - branch " + repository.branch : "") +
      " - " +
      (repository.url || "");

    const tiles = [
      ["Files", result.truncated ? metrics.totalFiles + "+" : metrics.totalFiles],
      ["Source files", metrics.sourceFiles],
      ["Languages", metrics.languages],
      ["Tests", metrics.testFiles],
      ["Docs score", metrics.documentationScore + "/100"],
      ["Total size", formatBytes(metrics.totalSize)],
    ];

    el.tiles.innerHTML = tiles
      .map(function (tile) {
        return (
          '<div class="tile"><span class="tile-label">' +
          escapeHtml(tile[0]) +
          '</span><span class="tile-value">' +
          escapeHtml(String(tile[1] === undefined ? "-" : tile[1])) +
          "</span></div>"
        );
      })
      .join("");

    if (result.warnings && result.warnings.length) {
      showAlert(result.warnings.join(" "), "info");
    }

    renderOverview(result, metrics);
    renderStructure(result);
    renderLanguages(result);
    renderStack(result);
    renderReport();

    el.results.hidden = false;
    el.results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderOverview(result, metrics) {
    const metadata = result.repository.metadata || {};
    const rows = [
      ["Repository", result.repository.url],
      ["Platform", result.repository.platform],
      ["Branch", result.repository.branch],
      ["Description", metadata.description || "No description provided"],
      ["Stars", metadata.stars],
      ["Forks", metadata.forks],
      ["License", metadata.license || "Not detected"],
      ["Top-level directories", (result.top_level_directories || []).length],
      ["Complexity estimate", (metrics.complexity || {}).level || "unknown"],
      ["Test file ratio", metrics.testRatio + "%"],
    ];

    panels.overview.innerHTML =
      '<h3>Repository overview</h3><table class="data-table"><tbody>' +
      rows
        .map(function (row) {
          return (
            "<tr><th>" + escapeHtml(row[0]) + "</th><td>" + escapeHtml(String(row[1])) + "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>";
  }

  function renderTree(node, depth) {
    depth = depth || 0;
    if (!node || !node.children || depth > 4) {
      return "";
    }
    return (node.children || [])
      .map(function (child) {
        if (child.type === "directory") {
          return (
            '<li class="dir">' +
            escapeHtml(child.name) +
            "/ (" +
            child.fileCount +
            " files)</li>" +
            renderTree(child, depth + 1)
          );
        }
        return '<li class="file">' + escapeHtml(child.name) + "</li>";
      })
      .join("");
  }

  function renderStructure(result) {
    const tree = result.directory_tree || { children: [] };
    const entries = (result.entry_points || []).concat(result.manifests || []);

    panels.structure.innerHTML =
      '<h3>Directory structure</h3><ul class="tree">' +
      (renderTree(tree) || '<li class="file">No files reported</li>') +
      "</ul>" +
      (entries.length
        ? '<h3 style="margin-top:1.75rem">Key files</h3><ul class="list-plain">' +
          entries
            .slice(0, 40)
            .map(function (path) {
              return "<li><code>" + escapeHtml(path) + "</code></li>";
            })
            .join("") +
          "</ul>"
        : "");
  }

  function renderLanguages(result) {
    const languages = result.languages || [];
    if (!languages.length) {
      panels.languages.innerHTML = "<h3>Language breakdown</h3><p class='muted'>No language statistics were reported.</p>";
      return;
    }
    const max = languages[0].bytes || 1;
    panels.languages.innerHTML =
      '<h3>Language breakdown</h3><table class="data-table"><thead><tr><th>Language</th><th>Share</th><th>Size</th></tr></thead><tbody>' +
      languages
        .map(function (entry) {
          const width = Math.round((entry.bytes / max) * 100);
          return (
            "<tr><td>" +
            escapeHtml(entry.language) +
            "</td><td><span class='bar' style='width:" +
            width +
            "px'></span> " +
            entry.percentage +
            "%</td><td>" +
            escapeHtml(formatBytes(entry.bytes)) +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>";
  }

  function renderStack(result) {
    const frameworks = result.frameworks || [];
    const dependencies = result.dependencies || [];
    const ciFiles = result.ci_files || [];

    panels.stack.innerHTML =
      "<h3>Frameworks and libraries</h3><div>" +
      (frameworks.length
        ? frameworks.map(function (name) {
            return '<span class="chip">' + escapeHtml(name) + "</span>";
          }).join("")
        : "<p class='muted'>No well-known frameworks were detected in the project manifests.</p>") +
      "</div>" +
      (dependencies.length
        ? '<h3 style="margin-top:1.75rem">Declared dependencies</h3><div>' +
          dependencies
            .slice(0, 60)
            .map(function (name) {
              return '<span class="chip">' + escapeHtml(name) + "</span>";
            })
            .join("") +
          "</div>"
        : "") +
      (ciFiles.length
        ? '<h3 style="margin-top:1.75rem">Continuous integration</h3><ul class="list-plain">' +
          ciFiles
            .map(function (path) {
              return "<li><code>" + escapeHtml(path) + "</code></li>";
            })
            .join("") +
          "</ul>"
        : "<h3 style='margin-top:1.75rem'>Continuous integration</h3><p class='muted'>No CI configuration was detected.</p>");
  }

  function renderReport() {
    panels.report.innerHTML =
      '<h3>Generated documentation</h3><pre class="report">' +
      escapeHtml(state.markdown || "No documentation was produced.") +
      "</pre>";
  }

  /* --------------------------------------------------------------- tabs */

  function activateTab(name) {
    document.querySelectorAll(".tab").forEach(function (tab) {
      const active = tab.dataset.panel === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    Object.keys(panels).forEach(function (key) {
      const panel = panels[key];
      const active = key === name;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
  }

  /* ----------------------------------------------------------- diagrams */

  async function loadMermaid() {
    if (state.mermaid) {
      return state.mermaid;
    }
    if (!window.__mermaidPromise) {
      window.__mermaidPromise = new Promise(function (resolve, reject) {
        const script = document.createElement("script");
        script.type = "module";
        script.src = MERMAID_CDN;
        script.onload = function () {
          resolve(true);
        };
        script.onerror = function () {
          reject(new Error("Mermaid could not be loaded"));
        };
        document.head.appendChild(script);
      });
    }
    await window.__mermaidPromise;
    const module = await import(MERMAID_CDN);
    module.default.initialize({
      startOnLoad: false,
      theme: "base",
      securityLevel: "loose",
      themeVariables: {
        primaryColor: "#E8F1F6",
        primaryTextColor: "#1F4E79",
        primaryBorderColor: "#2E86AB",
        lineColor: "#64748B",
        secondaryColor: "#F5F7FA",
        tertiaryColor: "#FFFFFF",
        fontFamily: "Inter, Segoe UI, sans-serif",
      },
    });
    state.mermaid = module.default;
    return state.mermaid;
  }

  async function loadDiagrams() {
    try {
      const response = await fetch("/api/architecture", { headers: { Accept: "application/json" } });
      if (!response.ok) {
        throw new Error("unreachable");
      }
      const payload = await response.json();
      const diagrams = payload.diagrams || [];

      el.diagramStatus.remove();
      el.diagramGrid.innerHTML = "";

      let mermaid = null;
      try {
        mermaid = await loadMermaid();
      } catch (error) {
        mermaid = null;
      }

      for (const diagram of diagrams) {
        const card = document.createElement("article");
        card.className = "diagram-card";
        card.innerHTML =
          "<h3>" + escapeHtml(diagram.title) + '</h3><div class="diagram-body"></div>';
        const body = card.querySelector(".diagram-body");

        if (mermaid) {
          try {
            const rendered = await mermaid.render(
              "diagram-" + diagram.id,
              diagram.source
            );
            body.innerHTML = rendered.svg;
          } catch (renderError) {
            body.innerHTML = '<pre class="diagram-source">' + escapeHtml(diagram.source) + "</pre>";
          }
        } else {
          body.innerHTML = '<pre class="diagram-source">' + escapeHtml(diagram.source) + "</pre>";
        }

        el.diagramGrid.appendChild(card);
      }
    } catch (error) {
      el.diagramStatus.textContent = "The diagrams could not be loaded right now.";
      el.diagramStatus.classList.add("muted");
    }
  }

  /* --------------------------------------------------------------- init */

  function init() {
    el.form.addEventListener("submit", submitAnalysis);
    el.exampleButton.addEventListener("click", function () {
      const current = EXAMPLES.indexOf(el.url.value.trim());
      const next = EXAMPLES[(current + 1) % EXAMPLES.length];
      el.url.value = next;
      el.urlError.textContent = "";
      el.url.removeAttribute("aria-invalid");
      el.url.focus();
    });

    document.querySelectorAll(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        activateTab(tab.dataset.panel);
      });
    });

    el.downloadMarkdown.addEventListener("click", function () {
      if (!state.markdown) {
        showAlert("Run an analysis before downloading.", "info");
        return;
      }
      const name = ((state.result && state.result.repository.name) || "repository").replace(
        /[^A-Za-z0-9._-]+/g,
        "-"
      );
      downloadFile(state.markdown, name + "-documentation.md", "text/markdown;charset=utf-8");
    });

    el.downloadHtml.addEventListener("click", function () {
      if (!state.html) {
        showAlert("Run an analysis before downloading.", "info");
        return;
      }
      const name = ((state.result && state.result.repository.name) || "repository").replace(
        /[^A-Za-z0-9._-]+/g,
        "-"
      );
      downloadFile(state.html, name + "-documentation.html", "text/html;charset=utf-8");
    });

    el.copyMarkdown.addEventListener("click", function () {
      if (!state.markdown) {
        showAlert("Run an analysis before copying.", "info");
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(state.markdown).then(
          function () {
            showAlert("The Markdown documentation was copied to the clipboard.", "success");
          },
          function () {
            showAlert("The clipboard is not available in this browser.", "error");
          }
        );
      } else {
        showAlert("The clipboard is not available in this browser.", "error");
      }
    });

    checkService();
    loadDiagrams();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();