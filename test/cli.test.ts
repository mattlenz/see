import { describe, expect, test } from "bun:test";
import { parseArgs, HelpError } from "../src/args";

describe("parseArgs", () => {
  test("parses positional file arguments", () => {
    const opts = parseArgs(["node", "see", "a.md", "b.png"]);
    expect(opts.files).toEqual(["a.md", "b.png"]);
    expect(opts.title).toBe("see");
    expect(opts.prompt).toBe("Add your response");
    expect(opts.noOpen).toBe(false);
  });

  test("parses --title", () => {
    const opts = parseArgs(["node", "see", "f.md", "--title", "My Review"]);
    expect(opts.title).toBe("My Review");
  });

  test("parses --prompt", () => {
    const opts = parseArgs(["node", "see", "f.md", "--prompt", "Any issues?"]);
    expect(opts.prompt).toBe("Any issues?");
  });

  test("parses --port", () => {
    const opts = parseArgs(["node", "see", "f.md", "--port", "8080"]);
    expect(opts.port).toBe(8080);
  });

  test("parses -p alias for --port", () => {
    const opts = parseArgs(["node", "see", "f.md", "-p", "9000"]);
    expect(opts.port).toBe(9000);
  });

  test("parses --out", () => {
    const opts = parseArgs(["node", "see", "f.md", "--out", "out.json"]);
    expect(opts.out).toBe("out.json");
  });

  test("parses -o alias for --out", () => {
    const opts = parseArgs(["node", "see", "f.md", "-o", "out.json"]);
    expect(opts.out).toBe("out.json");
  });

  test("parses --no-open", () => {
    const opts = parseArgs(["node", "see", "f.md", "--no-open"]);
    expect(opts.noOpen).toBe(true);
  });

  test("defaults when only files given", () => {
    const opts = parseArgs(["node", "see", "doc.md"]);
    expect(opts.title).toBe("see");
    expect(opts.prompt).toBe("Add your response");
    expect(opts.port).toBeUndefined();
    expect(opts.out).toBeUndefined();
    expect(opts.noOpen).toBe(false);
    expect(opts.files).toEqual(["doc.md"]);
  });

  test("throws on unknown flag", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--unknown"]);
    }).toThrow("unknown option");
  });

  test("throws on --title without value", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--title", "--port"]);
    }).toThrow("--title requires a value");
  });

  test("throws on --port with non-numeric value", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--port", "abc"]);
    }).toThrow("must be a number");
  });

  test("throws on --port out of range (0)", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--port", "0"]);
    }).toThrow("must be a number between 1 and 65535");
  });

  test("throws on --port out of range (70000)", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--port", "70000"]);
    }).toThrow("must be a number between 1 and 65535");
  });

  test("throws on --prompt without value", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--prompt", "--no-open"]);
    }).toThrow("--prompt requires a value");
  });

  test("throws on --out without value", () => {
    expect(() => {
      parseArgs(["node", "see", "f.md", "--out", "--no-open"]);
    }).toThrow("--out requires a value");
  });

  test("--help throws HelpError", () => {
    expect(() => {
      parseArgs(["node", "see", "--help"]);
    }).toThrow(HelpError);
  });

  test("-h throws HelpError", () => {
    expect(() => {
      parseArgs(["node", "see", "-h"]);
    }).toThrow(HelpError);
  });

  test("--help with files still throws HelpError", () => {
    expect(() => {
      parseArgs(["node", "see", "doc.md", "--help"]);
    }).toThrow(HelpError);
  });
});
