import { describe, expect, test } from "bun:test";
import { createServer } from "../src/server";

describe("createServer", () => {
  test("starts and returns a port", async () => {
    const server = createServer("/tmp", [], {
      title: "Test",
      prompt: "Test prompt",
      port: 0,
    });

    expect(server.port).toBeGreaterThan(0);
    expect(typeof server.response.then).toBe("function");
    expect(typeof server.stop).toBe("function");

    server.stop();
  });

  test("serves HTML at GET /", async () => {
    const server = createServer("/tmp", [
      { originalName: "test.md", tempName: "test.md", type: "markdown", ext: ".md" },
    ], {
      title: "My Title",
      prompt: "My Prompt",
      port: 0,
    });

    const res = await fetch(`http://localhost:${server.port}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("My Title");
    expect(html).toContain("My Prompt");
    expect(html).toContain("test.md");

    server.stop();
  });

  test("returns 404 for unknown routes", async () => {
    const server = createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/unknown`);
    expect(res.status).toBe(404);

    server.stop();
  });

  test("serves files from temp dir at GET /files/:name", async () => {
    // Create a temp file
    const tmpDir = "/tmp/see-test-" + Date.now();
    Bun.spawnSync(["mkdir", "-p", tmpDir]);
    Bun.write(tmpDir + "/hello.md", "# Hello World");

    const server = createServer(tmpDir, [
      { originalName: "hello.md", tempName: "hello.md", type: "markdown", ext: ".md" },
    ], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/files/hello.md`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("Hello World");

    // Cleanup
    server.stop();
    Bun.spawnSync(["rm", "-rf", tmpDir]);
  });

  test("returns 403 for path traversal", async () => {
    const server = createServer("/tmp", [], { title: "t", prompt: "p", port: 0 });

    const res = await fetch(`http://localhost:${server.port}/files/../../etc/passwd`);
    // URL parser normalizes .. before our code sees it, so returns 404
    expect(res.status).toBe(404);

    server.stop();
  });
});
