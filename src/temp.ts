import { randomBytes } from "crypto";
import { join, basename, extname } from "path";

export interface TempEntry {
  /** Original basename of the file */
  originalName: string;
  /** Basename in the temp directory (same as originalName) */
  tempName: string;
  /** Surface type for the UI */
  type: "markdown" | "code" | "image";
  /** Lowercase file extension */
  ext: string;
}

export interface TempSetup {
  /** Path to the temp directory */
  dir: string;
  /** Array of file entries */
  entries: TempEntry[];
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);
const TEXT_EXTS = new Set([".md", ".txt", ".markdown"]);

/**
 * Creates a temp directory under /tmp/see-<random> and copies all files there.
 * Returns the temp directory path and an array of file entries.
 */
export function setupTempDir(files: string[]): TempSetup {
  const id = randomBytes(8).toString("hex");
  const dir = `/tmp/see-${id}`;

  const result = Bun.spawnSync(["mkdir", "-p", dir]);
  if (result.exitCode !== 0) {
    console.error(`see: failed to create temp directory: ${result.stderr.toString()}`);
    process.exit(2);
  }

  const entries: TempEntry[] = files.map((file) => {
    const name = basename(file);
    const ext = extname(file).toLowerCase();
    const dest = join(dir, name);

    const cpResult = Bun.spawnSync(["cp", file, dest]);
    if (cpResult.exitCode !== 0) {
      console.error(`see: failed to copy ${file}: ${cpResult.stderr.toString()}`);
      process.exit(2);
    }

    const isImage = IMAGE_EXTS.has(ext);
    const isMarkdown = TEXT_EXTS.has(ext);

    let type: "markdown" | "code" | "image";
    if (isImage) {
      type = "image";
    } else if (isMarkdown) {
      type = "markdown";
    } else {
      // Code / unknown text files — shown as preformatted text
      type = "code";
    }

    return {
      originalName: name,
      tempName: name,
      type,
      ext,
    };
  });

  return { dir, entries };
}
