import { describe, expect, test } from "bun:test";
import { existsSync } from "fs";
import { setupTempDir } from "../src/temp";

describe("setupTempDir", () => {
  test("creates temp dir and copies files", () => {
    // Create test files
    const tmp = "/tmp/see-test-src-" + Date.now();
    Bun.spawnSync(["mkdir", "-p", tmp]);
    Bun.write(tmp + "/a.md", "# Hello");
    Bun.write(tmp + "/b.png", "fake-png");

    const result = setupTempDir([tmp + "/a.md", tmp + "/b.png"]);

    expect(result.dir).toStartWith("/tmp/see-");
    expect(existsSync(result.dir)).toBe(true);
    expect(existsSync(result.dir + "/a.md")).toBe(true);
    expect(existsSync(result.dir + "/b.png")).toBe(true);

    // Check entry metadata
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0].originalName).toBe("a.md");
    expect(result.entries[0].type).toBe("markdown");
    expect(result.entries[1].originalName).toBe("b.png");
    expect(result.entries[1].type).toBe("image");

    // Cleanup
    Bun.spawnSync(["rm", "-rf", result.dir, tmp]);
  });

  test("classifies code files as 'code' type", () => {
    const tmp = "/tmp/see-test-src-" + Date.now();
    Bun.spawnSync(["mkdir", "-p", tmp]);
    Bun.write(tmp + "/script.ts", "const x = 1;");

    const result = setupTempDir([tmp + "/script.ts"]);

    expect(result.entries[0].type).toBe("code");

    Bun.spawnSync(["rm", "-rf", result.dir, tmp]);
  });

  test("classifies unknown extensions as 'code' type", () => {
    const tmp = "/tmp/see-test-src-" + Date.now();
    Bun.spawnSync(["mkdir", "-p", tmp]);
    Bun.write(tmp + "/data.yaml", "key: value");

    const result = setupTempDir([tmp + "/data.yaml"]);

    expect(result.entries[0].type).toBe("code");

    Bun.spawnSync(["rm", "-rf", result.dir, tmp]);
  });
});
