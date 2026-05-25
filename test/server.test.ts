import { describe, expect, test } from "bun:test";
import { createServer } from "../src/server";

describe("createServer", () => {
  test("starts and returns a port", async () => {
    const server = await createServer("/tmp", [], {
      title: "Test",
      prompt: "Test prompt",
      port: 0,
    });

    expect(server.port).toBeGreaterThan(0);
    expect(typeof server.response.then).toBe("function");
    expect(typeof server.stop).toBe("function");

    server.stop();
  });

  test("serves index.html at GET /", async () => {
    const server = await createServer("/tmp", [
      { originalName: "test.md", tempName: "test.md", type: "markdown", ext: ".md" },
    ], {
      title: "My Title",
      prompt: "My Prompt",
      port: 0,
    });

    const res = await fetch(`http://localhost:${server.port}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("<div id=\"root\">");
    expect(html).toContain("app.js");

    server.stop();
  });

  test("serves /config endpoint", async () => {
    const server = await createServer("/tmp", [
      { originalName: "test.md", tempName: "test.md", type: "markdown", ext: ".md" },
    ], {
      title: "My Title",
      prompt: "My Prompt",
      port: 0,
    });

    const res = await fetch(`http://localhost:${server.port}/config`);
    expect(res.status).toBe(200);
    const config = await res.json();
    expect(config.title).toBe("My Title");
    expect(config.prompt).toBe("My Prompt");
    expect(config.entries).toHaveLength(1);
    expect(config.entries[0].originalName).toBe("test.md");
    expect(config.entries[0].type).toBe("markdown");

    server.stop();
  });

  test("returns 404 for unknown static routes", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });
    const res = await fetch(`http://localhost:${server.port}/nonexistent.html`);
    expect(res.status).toBe(404);
    server.stop();
  });

  test("returns 404 for unknown API routes", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });
    const res = await fetch(`http://localhost:${server.port}/unknown`);
    expect(res.status).toBe(404);
    server.stop();
  });

  test("serves files from temp dir at GET /files/:name", async () => {
    const tmpDir = "/tmp/see-test-" + Date.now();
    Bun.spawnSync(["mkdir", "-p", tmpDir]);
    Bun.write(tmpDir + "/hello.md", "# Hello World");

    const server = await createServer(tmpDir, [
      { originalName: "hello.md", tempName: "hello.md", type: "markdown", ext: ".md" },
    ], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/files/hello.md`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Hello World");

    server.stop();
    Bun.spawnSync(["rm", "-rf", tmpDir]);
  });

  test("GET /files/:name returns 404 for missing file", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });
    const res = await fetch(`http://localhost:${server.port}/files/nonexistent.md`);
    expect(res.status).toBe(404);
    server.stop();
  });

  test("path traversal returns 404 (URL normalized)", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });
    // fetch() normalizes .. away, so the server sees /etc/passwd
    const res = await fetch(`http://localhost:${server.port}/files/../../etc/passwd`);
    expect(res.status).toBe(404);
    server.stop();
  });

  test("POST /submit returns ok and resolves promise", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        global: "Looks good",
        files: [{ file: "doc.md", response: "Nice", annotations: [] }],
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);

    const data = await server.response;
    expect(data.global).toBe("Looks good");
    expect(data.files).toHaveLength(1);
    expect(data.files[0].file).toBe("doc.md");
    expect(data.files[0].response).toBe("Nice");

    server.stop();
  });

  test("POST /submit parses annotations", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    await fetch(`http://localhost:${server.port}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        global: "",
        files: [{
          file: "doc.md",
          response: "",
          annotations: [
            { exact: "hello", prefix: "say ", suffix: " world", text: "Change it" },
          ],
        }],
      }),
    });

    const data = await server.response;
    expect(data.files[0].annotations).toHaveLength(1);
    expect(data.files[0].annotations![0].exact).toBe("hello");
    expect(data.files[0].annotations![0].text).toBe("Change it");

    server.stop();
  });

  test("POST /submit returns 422 for missing body", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(422);

    server.stop();
  });

  test("POST /cancel invokes the onCancel callback", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    let cancelled = false;
    server.onCancel(() => { cancelled = true; });

    await fetch(`http://localhost:${server.port}/cancel`, { method: "POST" });

    expect(cancelled).toBe(true);
    server.stop();
  });

  test("POST /cancel returns ok", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/cancel`, { method: "POST" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);

    server.stop();
  });

  test("POST /cancel after submit is no-op", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    let cancelCalled = false;
    server.onCancel(() => { cancelCalled = true; });

    // First submit
    await fetch(`http://localhost:${server.port}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ global: "", files: [{ file: "a.md", response: "ok", annotations: [] }] }),
    });
    // Drain the response promise
    await server.response;

    // Then cancel — should not invoke the callback
    const res = await fetch(`http://localhost:${server.port}/cancel`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(cancelCalled).toBe(false);

    server.stop();
  });

  test("GET /app.js serves client bundle", async () => {
    const server = await createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/app.js`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("createRoot");
    expect(text).toContain("api.config");
    expect(text).toContain("api.submit");

    server.stop();
  });
});
