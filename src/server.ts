import { join, extname } from "path";
import type { TempEntry } from "./temp";
import type { SubmissionData } from "./format";

// ─── Types ───────────────────────────────────────────────────────────────────

export type { SubmissionData };

interface ServerOptions {
  title: string;
  prompt: string;
  port?: number;
}

interface ServerHandle {
  port: number;
  response: Promise<SubmissionData>;
  stop: () => void;
  /** Register a callback invoked when the user hits the Cancel button */
  onCancel: (cb: () => void) => void;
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
  header { margin-bottom: 2rem; user-select: none; -webkit-user-select: none; }
  h1 { font-size: 1.5rem; font-weight: 600; margin-bottom: 0.25rem; }
  .prompt { color: #656d76; font-size: 1rem; }
  .file-section {
    margin-bottom: 2rem;
    position: relative;
    overflow: visible;
  }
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
    user-select: none;
    -webkit-user-select: none;
  }
  .file-content {
    margin-bottom: 0.75rem;
    user-select: none;
    -webkit-user-select: none;
    cursor: crosshair;
  }
  .file-content img {
    max-width: 100%;
    height: auto;
  }
  .file-content .ann-hover {
    background: #ddf4ff;
    border-radius: 4px;
  }
  .file-content .ann-active {
    background: #b6e3ff;
    border-radius: 4px;
  }
  .file-content .ann-saved {
    background: #b6e3ff;
    border-radius: 4px;
  }
  .sel-box {
    position: fixed;
    z-index: 50;
    pointer-events: none;
    background: rgba(9, 105, 218, 0.08);
    border: 1px solid #0969da;
    border-radius: 3px;
  }
  .ann-marker {
    position: absolute;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: #0969da;
    color: #fff;
    border: none;
    cursor: pointer;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1rem;
    line-height: 1;
    box-shadow: 0 2px 6px rgba(0,0,0,0.12);
    transition: background 0.15s;
    padding: 0;
  }
  .ann-marker:hover { background: #0860ca; }
  .ann-marker.saved {
    background: #0969da;
    color: #fff;
    font-size: 0.7rem;
    cursor: pointer;
  }
  .ann-card {
    position: fixed;
    width: 260px;
    z-index: 25;
    background: #fff;
    border: 1px solid #d0d7de;
    border-radius: 8px;
    padding: 0.6rem 0.75rem;
    box-shadow: 0 4px 16px rgba(0,0,0,0.12);
  }
  .ann-card .ann-card-text {
    font-size: 0.78rem;
    color: #656d76;
    margin-bottom: 0.4rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }
  .ann-card input {
    width: 100%;
    border: none;
    border-bottom: 1px solid #d0d7de;
    padding: 0.2rem 0;
    font-family: inherit;
    font-size: 0.85rem;
    outline: none;
  }
  .ann-card input:focus {
    border-bottom-color: #0969da;
  }
  .ann-card .ann-card-save {
    background: #0969da;
    color: #fff;
    border: none;
    border-radius: 4px;
    padding: 0.25rem 0.75rem;
    font-size: 0.8rem;
    cursor: pointer;
  }
  .ann-card .ann-card-save:hover { background: #0860ca; }
  .ann-card .ann-card-actions {
    margin-top: 0.35rem;
    display: flex;
    gap: 0.35rem;
    justify-content: flex-end;
    align-items: center;
  }
  .ann-card .ann-card-cancel {
    background: transparent;
    color: #656d76;
    border: none;
    font-size: 0.8rem;
    cursor: pointer;
    padding: 0.25rem 0.5rem;
  }
  .ann-card .ann-card-cancel:hover { color: #cf222e; }
  @media (max-width: 768px) {
    .ann-marker, .ann-card { display: none; }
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
  .bottom-bar .cancel-btn {
    flex-shrink: 0;
    background: transparent;
    color: #656d76;
    border: 1px solid #d0d7de;
    border-radius: 6px;
    padding: 0.5rem 1rem;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s;
    white-space: nowrap;
  }
  .bottom-bar .cancel-btn:hover { background: #f6f8fa; }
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
    <button id="cancel-btn" class="cancel-btn">Cancel</button>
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

  // ── Helpers for annotation UI ──────────────────────────────────────

  function clearHighlights(fileSection) {
    // Remove active (unsaved) selections only
    var els = fileSection.querySelectorAll(".ann-hover, .ann-active");
    for (var i = 0; i < els.length; i++) {
      els[i].classList.remove("ann-hover", "ann-active");
    }
    // Remove unsaved markers (⊕), leave saved ones (✓)
    var markers = fileSection.querySelectorAll(".ann-marker:not(.saved)");
    for (var i = 0; i < markers.length; i++) markers[i].remove();
    // Remove open cards
    var cards = fileSection.querySelectorAll(".ann-card");
    for (var i = 0; i < cards.length; i++) cards[i].remove();
  }

  function getContentRight() {
    // Returns the right edge of the centered content area (for fixed-position cards)
    var body = document.body;
    var bodyRect = body.getBoundingClientRect();
    // body has max-width: 960px and margin: 0 auto
    var contentWidth = Math.min(960, bodyRect.width);
    var leftMargin = Math.max(0, (bodyRect.width - contentWidth) / 2);
    return leftMargin + contentWidth;
  }

  function getTextContext(contentEl, exact) {
    var fullText = contentEl.textContent || "";
    var startOffset = fullText.indexOf(exact);
    if (startOffset >= 0) {
      return {
        prefix: fullText.slice(Math.max(0, startOffset - 40), startOffset),
        suffix: fullText.slice(startOffset + exact.length, startOffset + exact.length + 40),
      };
    }
    return { prefix: "", suffix: "" };
  }

  function addMarker(fileSection, firstEl, file, exact, prefix, suffix) {
    // Position marker at top-right corner of the first selected element
    var sectionRect = fileSection.getBoundingClientRect();
    var elRect = firstEl.getBoundingClientRect();
    var top = elRect.top - sectionRect.top - 14; // center of circle at element top
    var left = elRect.right - sectionRect.left - 14; // center of circle at element right

    if (!selectionAnnotations[file]) selectionAnnotations[file] = [];
    var idx = selectionAnnotations[file].length;
    selectionAnnotations[file].push({ exact: exact, prefix: prefix, suffix: suffix, text: "" });

    var marker = document.createElement("button");
    marker.className = "ann-marker";
    marker.textContent = "+";
    marker.style.top = top + "px";
    marker.style.left = left + "px";
    marker.dataset.file = file;
    marker.dataset.idx = idx;
    marker.addEventListener("click", function (e) {
      e.stopPropagation();
      // Recalculate element position (user may have scrolled)
      var curRect = firstEl.getBoundingClientRect();
      var cardTop = curRect.top;

      // Close any other open cards in this section
      var open = fileSection.querySelectorAll(".ann-card");
      for (var i = 0; i < open.length; i++) open[i].remove();

      if (marker.classList.contains("saved")) {
        // Already saved — show read-only text
        var data = selectionAnnotations[file][idx];
        if (data.text) {
          var card = document.createElement("div");
          card.className = "ann-card";
          card.style.top = cardTop + "px";
          card.style.left = getContentRight() + "px";
          var textEl = document.createElement("div");
          textEl.className = "ann-card-text";
          textEl.textContent = data.text;
          card.appendChild(textEl);
          fileSection.appendChild(card);
        }
        return;
      }

      // Open input card
      var card = document.createElement("div");
      card.className = "ann-card";
      card.style.top = cardTop + "px";
      card.style.left = getContentRight() + "px";

      var input = document.createElement("input");
      input.type = "text";
      input.placeholder = "Add note…";
      card.appendChild(input);

      var actions = document.createElement("div");
      actions.className = "ann-card-actions";

      var cancelBtn = document.createElement("button");
      cancelBtn.className = "ann-card-cancel";
      cancelBtn.textContent = "Cancel";
      actions.appendChild(cancelBtn);

      var saveBtn = document.createElement("button");
      saveBtn.className = "ann-card-save";
      saveBtn.textContent = "Save";
      actions.appendChild(saveBtn);

      card.appendChild(actions);

      fileSection.appendChild(card);
      input.focus();

      function saveAnnotation() {
        var note = input.value.trim();
        if (note.length > 0) {
          selectionAnnotations[file][idx].text = note;
          marker.textContent = "\u2713";
          marker.classList.add("saved");
          // Change highlighted elements from active to saved
          var active = fileSection.querySelectorAll(".ann-active");
          for (var i = 0; i < active.length; i++) {
            active[i].classList.remove("ann-active");
            active[i].classList.add("ann-saved");
          }
        }
        card.remove();
      }

      function cancelAnnotation() {
        marker.remove();
        var active = fileSection.querySelectorAll(".ann-active");
        for (var i = 0; i < active.length; i++) active[i].classList.remove("ann-active");
        card.remove();
      }

      saveBtn.addEventListener("click", saveAnnotation);
      cancelBtn.addEventListener("click", cancelAnnotation);
      input.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") { ev.preventDefault(); saveAnnotation(); }
      });
    });

    fileSection.appendChild(marker);
  }

  // ── Box selection + click toggle ──────────────────────────────────

  var selectionAnnotations = {};
  var dragState = null;
  var selBox = null;

  function getContentContext(e) {
    var contentEl = e.target.closest(".file-content");
    if (!contentEl || e.target.closest(".ann-inline")) return null;
    var fileSection = e.target.closest(".file-section");
    if (!fileSection) return null;
    var fileName = fileSection.querySelector(".file-name");
    if (!fileName) return null;
    return { contentEl: contentEl, fileSection: fileSection, file: fileName.textContent.trim() };
  }

  var SELECTABLES = "p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, td, th";

  document.addEventListener("mousedown", function (e) {
    var ctx = getContentContext(e);
    if (!ctx) {
      // Click on marker or card → don't clear
      if (e.target.closest(".ann-marker, .ann-card")) return;
      // Click outside content → clear all selections
      var allSections = document.querySelectorAll(".file-section");
      for (var s = 0; s < allSections.length; s++) clearHighlights(allSections[s]);
      return;
    }
    dragState = { startX: e.clientX, startY: e.clientY, ctx: ctx };
    selBox = document.createElement("div");
    selBox.className = "sel-box";
    selBox.style.left = e.clientX + "px";
    selBox.style.top = e.clientY + "px";
    selBox.style.width = "0px";
    selBox.style.height = "0px";
    document.body.appendChild(selBox);
  });

  document.addEventListener("mousemove", function (e) {
    if (!dragState || !selBox) return;
    var x1 = dragState.startX, y1 = dragState.startY;
    var x2 = e.clientX, y2 = e.clientY;
    var left = Math.min(x1, x2), top = Math.min(y1, y2);
    var width = Math.abs(x2 - x1), height = Math.abs(y2 - y1);
    selBox.style.left = left + "px";
    selBox.style.top = top + "px";
    selBox.style.width = width + "px";
    selBox.style.height = height + "px";

    // Live hit-test during drag
    var contentEl = dragState.ctx.contentEl;
    var targets = contentEl.querySelectorAll(SELECTABLES);
    var selRect = { left: left, top: top, right: left + width, bottom: top + height };
    for (var i = 0; i < targets.length; i++) {
      var r = targets[i].getBoundingClientRect();
      var hit = r.right > selRect.left && r.left < selRect.right && r.bottom > selRect.top && r.top < selRect.bottom;
      targets[i].classList.toggle("ann-hover", hit);
    }
  });

  document.addEventListener("mouseup", function (e) {
    if (!dragState || !selBox) return;
    var rect = selBox.getBoundingClientRect();
    selBox.remove();
    selBox = null;
    var ctx = dragState.ctx;
    dragState = null;

    // Remove live hover highlights
    var allHover = ctx.contentEl.querySelectorAll(".ann-hover");
    for (var k = 0; k < allHover.length; k++) allHover[k].classList.remove("ann-hover");

    // ── Click (no drag) → toggle single element ──────────────────────
    if (rect.width < 5 && rect.height < 5) {
      var el = document.elementFromPoint(rect.left, rect.top);
      if (!el) { clearHighlights(ctx.fileSection); return; }

      var target = el.closest(SELECTABLES);
      if (!target || !ctx.contentEl.contains(target)) {
        // Clicked on whitespace between elements → clear
        clearHighlights(ctx.fileSection);
        return;
      }

      if (target.classList.contains("ann-active") || target.classList.contains("ann-saved")) {
        target.classList.remove("ann-active", "ann-saved");
        // Remove most recently added marker for this file (simple heuristic)
        var markers = fileSection.querySelectorAll('.ann-marker[data-file="' + ctx.file + '"]');
        if (markers.length > 0) markers[markers.length - 1].remove();
      } else {
        clearHighlights(ctx.fileSection);
        target.classList.add("ann-active");
        var exact = (target.textContent || "").trim().slice(0, 300);
        var ctx2 = getTextContext(ctx.contentEl, exact);
        addMarker(ctx.fileSection, target, ctx.file, exact, ctx2.prefix, ctx2.suffix);
      }
      return;
    }

    // ── Drag → multi-select via intersecting elements ────────────────
    var targets = ctx.contentEl.querySelectorAll(SELECTABLES);
    var hitEls = [];
    for (var i = 0; i < targets.length; i++) {
      var r = targets[i].getBoundingClientRect();
      if (r.right > rect.left && r.left < rect.right && r.bottom > rect.top && r.top < rect.bottom) {
        hitEls.push(targets[i]);
      }
    }
    if (hitEls.length === 0) return;

    // Build TextQuoteSelector from hit elements
    var exact = "";
    for (var j = 0; j < hitEls.length && exact.length < 300; j++) {
      var t = (hitEls[j].textContent || "").trim();
      if (t.length > 0) {
        if (exact.length > 0) exact += " ";
        exact += t.slice(0, 300 - exact.length);
      }
    }
    if (exact.length === 0) return;

    clearHighlights(ctx.fileSection);
    for (var k = 0; k < hitEls.length; k++) hitEls[k].classList.add("ann-active");
    var ctx2 = getTextContext(ctx.contentEl, exact);
    addMarker(ctx.fileSection, hitEls[0], ctx.file, exact, ctx2.prefix, ctx2.suffix);
  });

  // ── Submit ───────────────────────────────────────────────────────────
  document.getElementById("submit-btn").addEventListener("click", async function () {
    var globalResponse = document.getElementById("global-response").value;

    var fileResponses = [];
    document.querySelectorAll(".file-response").forEach(function (ta) {
      var file = ta.dataset.file;
      fileResponses.push({
        file: file,
        response: ta.value,
        annotations: selectionAnnotations[file] || [],
      });
    });

    fetch("/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ global: globalResponse, files: fileResponses }),
    }).catch(function () {});

    document.body.innerHTML =
      '<div class="thank-you"><div class="check">&#10003;</div><h1>Response submitted</h1><p>This tab will close shortly...</p></div>';
    setTimeout(function () { window.close(); }, 3000);
  });

  // ── Cancel ────────────────────────────────────────────────────────────
  document.getElementById("cancel-btn").addEventListener("click", async function () {
    fetch("/cancel", { method: "POST" }).catch(function () {});
    document.body.innerHTML =
      '<div class="thank-you"><div class="check" style="color:#656d76">&#10005;</div><h1>Cancelled</h1><p>No response submitted.</p></div>';
    setTimeout(function () { window.close(); }, 2000);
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
  let resolveResponse: (data: SubmissionData) => void;
  const response = new Promise<SubmissionData>((resolve) => {
    resolveResponse = resolve;
  });

  let cancelHandler: () => void = () => {};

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
          const data: SubmissionData = {
            global: typeof body.global === "string" ? body.global : "",
            files: Array.isArray(body.files)
              ? body.files.map((f: unknown) => ({
                  file: String((f as { file?: string }).file ?? ""),
                  response: String((f as { response?: string }).response ?? ""),
                  annotations: Array.isArray((f as { annotations?: unknown }).annotations)
                    ? (f as { annotations: unknown[] }).annotations.map((a: unknown) => ({
                        exact: String((a as { exact?: string }).exact ?? ""),
                        prefix: String((a as { prefix?: string }).prefix ?? ""),
                        suffix: String((a as { suffix?: string }).suffix ?? ""),
                        text: String((a as { text?: string }).text ?? ""),
                      }))
                    : [],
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

      // ── Cancel ───────────────────────────────────────────────────────
      if (url.pathname === "/cancel" && method === "POST") {
        cancelHandler();
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response("Not found", { status: 404 });
    },
  });

  return {
    port: server.port as number,
    response,
    stop: () => server.stop(),
    onCancel: (cb) => { cancelHandler = cb; },
  };
}
