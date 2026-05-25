#!/usr/bin/env bun
import { existsSync } from "fs";
import { basename } from "path";
import { setupTempDir } from "./temp";
import { createServer } from "./server";
import { formatOutput } from "./format";
import { parseArgs } from "./args";
import type { CliOptions } from "./args";
import type { SubmissionData } from "./shared";

// ─── Main ────────────────────────────────────────────────────────────────────

let opts: CliOptions;
try {
  opts = parseArgs(process.argv);
} catch (err) {
  console.error(`see: ${(err as Error).message}`);
  process.exit(1);
}

// Require at least one file
if (opts.files.length === 0) {
  console.error("see: at least one file is required");
  process.exit(1);
}

// Validate all files exist
for (const file of opts.files) {
  if (!existsSync(file)) {
    console.error(`see: file not found: ${file}`);
    process.exit(1);
  }
}

// ─── Setup ───────────────────────────────────────────────────────────────────

const temp = setupTempDir(opts.files);

// Clean up temp dir on exit
process.on("exit", () => {
  Bun.spawnSync(["rm", "-rf", temp.dir]);
});

// ─── Server ───────────────────────────────────────────────────────────────────

const server = await createServer(temp.dir, temp.entries, {
  title: opts.title,
  prompt: opts.prompt,
  port: opts.port,
});

console.error(`see: open http://localhost:${server.port}`);

// Open browser (macOS `open` command, works out of the box)
if (!opts.noOpen) {
  const result = Bun.spawnSync(["open", `http://localhost:${server.port}`]);
  if (result.exitCode !== 0) {
    console.error(`see: failed to open browser: ${result.stderr.toString()}`);
    console.error(`see: manually open http://localhost:${server.port}`);
  }
}

// ─── Wait for response or cancellation ───────────────────────────────────────

const startTime = Date.now();

let cancelled = false;
let cancelReject: (err: Error) => void = () => {};
const cancellation = new Promise<never>((_, reject) => {
  cancelReject = reject;
  process.on("SIGINT", () => {
    cancelled = true;
    reject(new Error("cancelled"));
  });
  process.on("SIGTERM", () => {
    cancelled = true;
    reject(new Error("cancelled"));
  });
});

// Cancel button in the UI triggers the same flow as SIGINT
server.onCancel(() => {
  cancelled = true;
  cancelReject(new Error("cancelled"));
});

let result: SubmissionData;
try {
  result = await Promise.race([server.response, cancellation]);
} catch {
  server.stop();
  const output = formatOutput(
    { global: "", files: opts.files.map((f) => ({ file: basename(f), response: "" })) },
    { title: opts.title, prompt: opts.prompt, duration_ms: Date.now() - startTime, exit: "cancelled" },
  );
  console.log(JSON.stringify(output, null, 2));
  process.exit(3);
}

// Brief pause to let the HTTP response reach the browser before shutdown
await Bun.sleep(500);
server.stop();

const output = formatOutput(
  result,
  { title: opts.title, prompt: opts.prompt, duration_ms: Date.now() - startTime, exit: "submitted" },
);

const json = JSON.stringify(output, null, 2);

// stdout = JSON only
console.log(json);

// Optionally write to file
if (opts.out) {
  await Bun.write(opts.out, json);
}

process.exit(0);
