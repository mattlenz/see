import { join, extname } from "path";
import type { TempEntry } from "./temp";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ResponseData {
  global?: string;
  files: Array<{ file: string; response: string }>;
}

interface ServerOptions {
  title: string;
  prompt: string;
  port?: number;
}

interface ServerHandle {
  port: number;
  response: Promise<ResponseData>;
  stop: () => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".markdown": "text/markdown; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json",
};

function getContentType(fileName: string): string {
  const ext = extname(fileName).toLowerCase();
  return CONTENT_TYPES[ext] || "application/octet-stream";
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ─── UI Template ─────────────────────────────────────────────────────────────

function renderUI(
  title: string,
  prompt: string,
  entries: TempEntry[],
): string {
  const fileSections = entries
    .map((entry) => {
      const filePath = `/files/${entry.originalName}`;

      if (entry.type === "image") {
        return `
        <section class="file-section">
          <h2 class="file-name">${escapeHtml(entry.originalName)}</h2>
          <div class="file-content">
            <img src="${filePath}" alt="${escapeHtml(entry.originalName)}" />
          </div>
          <div class="response-area">
            <label for="response-${escapeHtml(entry.originalName)}">Your response:</label>
            <textarea id="response-${escapeHtml(entry.originalName)}" class="file-response" data-file="${escapeHtml(entry.originalName)}" placeholder="Add your response for this file..."></textarea>
          </div>
        </section>`;
      }

      if (entry.type === "code") {
        return `
        <section class="file-section">
          <h2 class="file-name">${escapeHtml(entry.originalName)}</h2>
          <div class="file-content code-body" data-src="${filePath}">
            <div class="loading">Loading…</div>
          </div>
          <div class="response-area">
            <label for="response-${escapeHtml(entry.originalName)}">Your response:</label>
            <textarea id="response-${escapeHtml(entry.originalName)}" class="file-response" data-file="${escapeHtml(entry.originalName)}" placeholder="Add your response for this file..."></textarea>
          </div>
        </section>`;
      }

      // markdown
      return `
      <section class="file-section">
        <h2 class="file-name">${escapeHtml(entry.originalName)}</h2>
        <div class="file-content markdown-body" data-src="${filePath}">
          <div class="loading">Loading…</div>
        </div>
        <div class="response-area">
          <label for="response-${escapeHtml(entry.originalName)}">Your response:</label>
          <textarea id="response-${escapeHtml(entry.originalName)}" class="file-response" data-file="${escapeHtml(entry.originalName)}" placeholder="Add your response for this file..."></textarea>
        </div>
      </section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/github-markdown-css@5.8.1/github-markdown.min.css" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #1f2328;
    line-height: 1.6;
    padding: 2rem 1rem 6rem;
    max-width: 960px;
    margin: 0 auto;
  }
  header { margin-bottom: 2rem; }
  h1 { font-size: 1.5rem; font-weight: 600; margin-bottom: 0.25rem; }
  .prompt { color: #656d76; font-size: 1rem; }
  .file-section { margin-bottom: 2rem; }
  .file-name {
    font-size: 0.85rem;
    font-weight: 600;
    color: #656d76;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 0.75rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid #e1e4e8;
    font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  }
  .file-content { margin-bottom: 0.75rem; }
  .file-content img {
    max-width: 100%;
    height: auto;
  }
  .loading { color: #656d76; font-style: italic; }
  .code-body pre {
    background: #f6f8fa;
    padding: 1rem;
    overflow-x: auto;
    font-size: 0.85rem;
    line-height: 1.45;
    border-radius: 4px;
  }
  .code-body code {
    font-family: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  }
  textarea {
    width: 100%;
    min-height: 60px;
    padding: 0.5rem 0;
    border: none;
    border-bottom: 1px solid #d0d7de;
    border-radius: 0;
    font-family: inherit;
    font-size: 0.9rem;
    line-height: 1.5;
    resize: vertical;
    transition: border-color 0.15s;
    outline: none;
  }
  textarea:focus {
    border-bottom-color: #0969da;
  }
  textarea::placeholder { color: #8b949e; }
  .markdown-body { font-size: 0.95rem; }
  .markdown-body pre { border-radius: 4px; }
  .markdown-body code { font-size: 0.85em; }

  /* Fixed bottom bar */
  .bottom-bar {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    background: #fff;
    border-top: 1px solid #e1e4e8;
    padding: 0.75rem 1rem;
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    max-width: 960px;
    margin: 0 auto;
  }
  .bottom-bar textarea {
    flex: 1;
    min-height: 36px;
    max-height: 80px;
    padding: 0.35rem 0;
    border-bottom: 1px solid #d0d7de;
    font-size: 0.9rem;
  }
  .bottom-bar button {
    flex-shrink: 0;
    background: #0969da;
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 0.5rem 1.25rem;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s;
    white-space: nowrap;
  }
  .bottom-bar button:hover { background: #0860ca; }
  .bottom-bar button:active { background: #0550ae; }

  /* thank-you page */
  .thank-you {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 60vh;
    text-align: center;
  }
  .thank-you h1 { font-size: 2rem; }
  .thank-you p { color: #656d76; margin-top: 0.5rem; }
  .thank-you .check { font-size: 4rem; margin-bottom: 1rem; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <p class="prompt">${escapeHtml(prompt)}</p>
  </header>

  ${fileSections}

  <div class="bottom-bar">
    <textarea id="global-response" placeholder="Global response…" rows="1"></textarea>
    <button id="submit-btn">Submit</button>
  </div>

<script src="https://cdn.jsdelivr.net/npm/marked@15.0.7/marked.min.js"></script>
<script>
(function () {
  // ── Render markdown content ──────────────────────────────────────────
  async function renderMarkdown() {
    const els = document.querySelectorAll(".markdown-body");
    for (const el of els) {
      const src = el.dataset.src;
      if (!src) continue;
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const text = await res.text();
        if (typeof marked !== "undefined" && marked.parse) {
          el.innerHTML = marked.parse(text);
        } else {
          el.textContent = text;
        }
      } catch (err) {
        el.innerHTML = '<p style="color:#cf222e">Failed to load: ' + escapeHtml(err.message) + "</p>";
      }
    }
  }

  // ── Render code content (plain text in <pre>) ───────────────────────
  async function renderCode() {
    const els = document.querySelectorAll(".code-body");
    for (const el of els) {
      const src = el.dataset.src;
      if (!src) continue;
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const text = await res.text();
        el.innerHTML = '<pre><code>' + escapeHtml(text) + '</code></pre>';
      } catch (err) {
        el.innerHTML = '<p style="color:#cf222e">Failed to load: ' + escapeHtml(err.message) + "</p>";
      }
    }
  }

  function escapeHtml(str) {
    var div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  renderMarkdown();
  renderCode();

  // ── Submit ───────────────────────────────────────────────────────────
  document.getElementById("submit-btn").addEventListener("click", async function () {
    var globalResponse = document.getElementById("global-response").value;

    var fileResponses = [];
    document.querySelectorAll(".file-response").forEach(function (ta) {
      fileResponses.push({
        file: ta.dataset.file,
        response: ta.value,
      });
    });

    var payload = {
      global: globalResponse,
      files: fileResponses,
    };

    // Fire-and-forget: the server will receive the data.
    // We don't wait for the response since the server may shut down
    // immediately after processing.
    fetch("/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(function () { /* ignore — server may shut down */ });

    // Show thank-you immediately on the client side
    document.body.innerHTML =
      '<div class="thank-you"><div class="check">&#10003;</div><h1>Response submitted</h1><p>You may close this tab.</p></div>';
  });
})();
</script>
</body>
</html>`;
}

// ─── Server ───────────────────────────────────────────────────────────────────

export function createServer(
  tempDir: string,
  entries: TempEntry[],
  options: ServerOptions,
): ServerHandle {
  let resolveResponse: (data: ResponseData) => void;
  const response = new Promise<ResponseData>((resolve) => {
    resolveResponse = resolve;
  });

  const server = Bun.serve({
    port: options.port ?? 0,
    async fetch(req) {
      const url = new URL(req.url);
      const method = req.method;

      // ── Serve UI ─────────────────────────────────────────────────────
      if (url.pathname === "/" && method === "GET") {
        const html = renderUI(options.title, options.prompt, entries);
        return new Response(html, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }

      // ── Serve files (images, markdown, etc.) ─────────────────────────
      if (url.pathname.startsWith("/files/") && method === "GET") {
        const fileName = url.pathname.slice("/files/".length);
        if (!fileName || fileName.includes("..")) {
          return new Response("Forbidden", { status: 403 });
        }
        const filePath = join(tempDir, fileName);

        const file = Bun.file(filePath);
        const exists = await file.exists();
        if (!exists) {
          return new Response("Not found", { status: 404 });
        }
        const contentType = getContentType(fileName);
        return new Response(file, {
          headers: { "Content-Type": contentType },
        });
      }

      // ── Submit ───────────────────────────────────────────────────────
      if (url.pathname === "/submit" && method === "POST") {
        try {
          const body = await req.json();
          const data: ResponseData = {
            global: typeof body.global === "string" ? body.global : "",
            files: Array.isArray(body.files)
              ? body.files.map((f: unknown) => ({
                  file: String((f as { file?: string }).file ?? ""),
                  response: String((f as { response?: string }).response ?? ""),
                }))
              : [],
          };
          resolveResponse(data);
          // Client shows its own thank-you, so just acknowledge
          return new Response(JSON.stringify({ ok: true }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch {
          return new Response("Invalid JSON body", { status: 400 });
        }
      }

      return new Response("Not found", { status: 404 });
    },
  });

  return {
    port: server.port as number,
    response,
    stop: () => server.stop(),
  };
}
