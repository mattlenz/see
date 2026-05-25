import { Elysia, t, NotFoundError } from "elysia";
import { staticPlugin } from "@elysiajs/static";
import { join, extname } from "path";
import type { TempEntry } from "./temp";
import type { SubmissionData } from "./shared";

// ─── Content types ──────────────────────────────────────────────────────────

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
  ".js": "application/javascript",
  ".css": "text/css",
  ".map": "application/json",
};

function getContentType(fileName: string): string {
  const ext = extname(fileName).toLowerCase();
  return CONTENT_TYPES[ext] || "application/octet-stream";
}

// ─── Annotation schema for POST /submit ─────────────────────────────────────

const FileEntrySchema = t.Object({
  file: t.String(),
  response: t.String(),
  annotations: t.Optional(
    t.Array(
      t.Object({
        exact: t.String(),
        prefix: t.String(),
        suffix: t.String(),
        text: t.String(),
      }),
    ),
  ),
});

// ─── Server factory ─────────────────────────────────────────────────────────

export interface ServerOptions {
  title: string;
  prompt: string;
  port?: number;
}

export interface ServerHandle {
  port: number;
  response: Promise<SubmissionData>;
  stop: () => void;
  onCancel: (cb: () => void) => void;
  app: Elysia;
}

// ─── App builder (separated for type export) ────────────────────────────────

function buildApp(
  tempDir: string,
  entries: TempEntry[],
  options: ServerOptions,
  clientBundle: string,
) {
  return new Elysia()
    .use(staticPlugin({ prefix: "/" }))
    .get("/config", () => ({
      title: options.title,
      prompt: options.prompt,
      entries: entries.map((e) => ({
        originalName: e.originalName,
        type: e.type,
      })),
    }))
    .get("/files/:name", async ({ params: { name }, set }) => {
      if (!name || name.includes("..")) {
        set.status = 403;
        return "Forbidden";
      }
      const filePath = join(tempDir, name);
      const file = Bun.file(filePath);
      const exists = await file.exists();
      if (!exists) {
        throw new NotFoundError("Not found");
      }
      return new Response(file, {
        headers: { "Content-Type": getContentType(name) },
      });
    })
    .post(
      "/submit",
      ({ body }) => {
        submitted = true;
        resolveResponse(body);
        return { ok: true };
      },
      {
        body: t.Object({
          global: t.Optional(t.String()),
          files: t.Array(FileEntrySchema),
        }),
      },
    )
    .post("/cancel", () => {
      if (!submitted) cancelHandler();
      return { ok: true };
    })
    .get("/app.js", () =>
      new Response(clientBundle, {
        headers: { "Content-Type": "application/javascript; charset=utf-8" },
      }),
    );
}

export type App = ReturnType<typeof buildApp>;

// ─── Mutable state for route closures ───────────────────────────────────────

let resolveResponse!: (data: SubmissionData) => void;
let submitted = false;
let cancelHandler: () => void = () => {};

export async function createServer(
  tempDir: string,
  entries: TempEntry[],
  options: ServerOptions,
): Promise<ServerHandle> {
  // Reset per-invocation state
  submitted = false;
  cancelHandler = () => {};
  const response = new Promise<SubmissionData>((resolve) => {
    resolveResponse = resolve;
  });

  // Build client bundle
  const publicDir = join(import.meta.dir, "..", "public");

  const bundleResult = await Bun.build({
    entrypoints: [join(publicDir, "index.tsx")],
    format: "esm",
    target: "browser",
    minify: false,
  });

  if (!bundleResult.success) {
    console.error(bundleResult.logs);
    throw new Error("Failed to build client bundle");
  }

  const clientBundle = await bundleResult.outputs[0].text();

  // Create fresh app instance per invocation
  const app = buildApp(tempDir, entries, options, clientBundle);
  app.listen(options.port ?? 0);

  return {
    port: app.server!.port as number,
    response,
    stop: () => app.stop(),
    onCancel: (cb) => {
      cancelHandler = cb;
    },
    app,
  };
}
