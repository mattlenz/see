import { describe, expect, test } from "bun:test";
import { existsSync } from "fs";

const CLI = "bun run src/index.ts";

/**
 * Spawn the see CLI in --no-open mode, wait for the URL on stderr,
 * POST /submit, then return { exitCode, stdout, stderr }.
 */
async function runSee(
  args: string[],
  submitBody?: object,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(["/bin/sh", "-c", `${CLI} ${args.join(" ")}`], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env },
  });

  const decoder = new TextDecoder();
  let stderr = "";
  let port: number | null = null;
  const reader = proc.stderr.getReader();

  // Read stderr until we find the URL
  while (port === null) {
    const { done, value } = await reader.read();
    if (done) break;
    stderr += decoder.decode(value, { stream: true });
    const m = stderr.match(/http:\/\/localhost:(\d+)/);
    if (m) port = parseInt(m[1], 10);
  }

  if (port === null) {
    // Process may have exited early — read remaining stderr
    const { value } = await reader.read();
    if (value) stderr += decoder.decode(value);
    const exitCode = await proc.exited;
    const stdout = await new Response(proc.stdout).text();
    return { exitCode, stdout, stderr };
  }

  // We have the port — submit the response
  if (submitBody) {
    await fetch(`http://localhost:${port}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(submitBody),
    });
  } else {
    // No body = cancel (server kills itself before responding, so ignore errors)
    try {
      await fetch(`http://localhost:${port}/cancel`, { method: "POST" });
    } catch {
      // Expected — server stops mid-response
    }
  }

  // Wait for the process to exit
  const exitCode = await proc.exited;
  const stdout = await new Response(proc.stdout).text();

  // Read any remaining stderr
  try {
    const { value } = await reader.read();
    if (value) stderr += decoder.decode(value);
  } catch {
    // stream already closed
  }

  return { exitCode, stdout, stderr };
}

describe("CLI integration", () => {
  test("--help prints usage and exits 0", async () => {
    const { exitCode, stdout } = await runSee(["--help"]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("see — Let a human review your files");
    expect(stdout).toContain("--title");
    expect(stdout).toContain("--port");
    expect(stdout).toContain("--no-open");
  });

  test("--help takes priority over files", async () => {
    const { exitCode, stdout } = await runSee(["doc.md", "--help"]);
    expect(exitCode).toBe(0);
    expect(stdout).toContain("--help");
  });

  test("no files exits with code 1", async () => {
    const { exitCode, stderr } = await runSee(["--no-open"]);
    expect(exitCode).toBe(1);
    expect(stderr).toContain("at least one file is required");
  });

  test("non-existent file exits with code 1", async () => {
    const { exitCode, stderr } = await runSee(["nonexistent-12345.md", "--no-open"]);
    expect(exitCode).toBe(1);
    expect(stderr).toContain("file not found");
  });

  test("full pipeline — submit produces valid JSON on stdout", async () => {
    const tmp = "/tmp/see-int-" + Date.now() + ".md";
    Bun.write(tmp, "# Integration Test");

    const { exitCode, stdout, stderr } = await runSee(
      [tmp, "--no-open", "--title", "IntTest", "--prompt", "Works?"],
      {
        global: "Overall good",
        files: [
          { file: "see-int.md", response: "Passed", annotations: [] },
        ],
      },
    );

    expect(exitCode).toBe(0);

    const output = JSON.parse(stdout);
    expect(output["@context"]).toBe("https://www.w3.org/ns/anno.jsonld");
    expect(output.type).toBe("AnnotationCollection");
    expect(output.total).toBe(1);
    expect(output.first[0].body.value).toBe("Passed");
    expect(output.first[0].target.source).toBe("see-int.md");
    expect(output.global).toBe("Overall good");
    expect(output.meta.title).toBe("IntTest");
    expect(output.meta.prompt).toBe("Works?");
    expect(output.meta.exit).toBe("submitted");
    expect(output.meta.duration_ms).toBeGreaterThan(0);

    // stderr should contain the URL
    expect(stderr).toContain("http://localhost:");

    Bun.spawnSync(["rm", "-f", tmp]);
  });

  test("--out writes JSON file", async () => {
    const tmp = "/tmp/see-int-" + Date.now() + ".md";
    const outFile = "/tmp/see-int-" + Date.now() + "-out.json";
    Bun.write(tmp, "# Output test");

    const { exitCode } = await runSee(
      [tmp, "--no-open", "--out", outFile],
      {
        global: "",
        files: [{ file: "see-int.md", response: "file output", annotations: [] }],
      },
    );

    expect(exitCode).toBe(0);
    expect(existsSync(outFile)).toBe(true);

    const content = Bun.file(outFile);
    const text = await content.text();
    const output = JSON.parse(text);
    expect(output.meta.exit).toBe("submitted");
    expect(output.total).toBe(1);

    Bun.spawnSync(["rm", "-f", tmp, outFile]);
  });

  test("cancel exits with code 3", async () => {
    const tmp = "/tmp/see-int-" + Date.now() + ".md";
    Bun.write(tmp, "# Cancel test");

    const { exitCode, stdout } = await runSee([tmp, "--no-open"], null);

    expect(exitCode).toBe(3);
    const output = JSON.parse(stdout);
    expect(output.meta.exit).toBe("cancelled");
    expect(output.total).toBe(0);

    Bun.spawnSync(["rm", "-f", tmp]);
  });
});
