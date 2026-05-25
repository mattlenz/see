import { describe, expect, test } from "bun:test";
import { formatOutput } from "../src/format";
import type { SubmissionData } from "../src/shared";

describe("formatOutput", () => {
  test("produces valid AnnotationCollection structure", () => {
    const data: SubmissionData = {
      global: "Overall looks good",
      files: [
        { file: "doc.md", response: "Needs revision", annotations: [] },
      ],
    };

    const result = formatOutput(data, {
      title: "Review",
      prompt: "Any issues?",
      duration_ms: 1234,
      exit: "submitted",
    });

    expect(result["@context"]).toBe("https://www.w3.org/ns/anno.jsonld");
    expect(result.type).toBe("AnnotationCollection");
    expect(result.label).toBe("Review");
    expect(result.total).toBe(1);
    expect(result.global).toBe("Overall looks good");
    expect(result.meta.exit).toBe("submitted");
    expect(result.meta.duration_ms).toBe(1234);
  });

  test("creates Annotation for each file response", () => {
    const data: SubmissionData = {
      files: [
        { file: "a.md", response: "Fix this", annotations: [] },
        { file: "b.md", response: "Good", annotations: [] },
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    expect(result.total).toBe(2);
    expect(result.first).toHaveLength(2);
    expect(result.first[0].target.source).toBe("a.md");
    expect(result.first[1].target.source).toBe("b.md");
  });

  test("skips empty file responses", () => {
    const data: SubmissionData = {
      files: [
        { file: "a.md", response: "", annotations: [] },
        { file: "b.md", response: "Has feedback", annotations: [] },
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    expect(result.total).toBe(1);
    expect(result.first[0].target.source).toBe("b.md");
  });

  test("creates Annotation for each text selection", () => {
    const data: SubmissionData = {
      files: [
        {
          file: "doc.md",
          response: "",
          annotations: [
            { exact: "important", prefix: "an ", suffix: " word", text: "Emphasize" },
            { exact: "key point", prefix: "The ", suffix: " is", text: "Rewrite" },
          ],
        },
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    expect(result.total).toBe(2);
    expect(result.first[0].target.selector?.type).toBe("TextQuoteSelector");
    expect(result.first[0].target.selector?.exact).toBe("important");
    expect(result.first[0].target.selector?.prefix).toBe("an ");
    expect(result.first[0].target.selector?.suffix).toBe(" word");
    expect(result.first[0].body.value).toBe("Emphasize");
  });

  test("includes both file-level and selection annotations", () => {
    const data: SubmissionData = {
      files: [
        {
          file: "doc.md",
          response: "Overall feedback",
          annotations: [
            { exact: "selected", prefix: "", suffix: "", text: "Selection note" },
          ],
        },
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    expect(result.total).toBe(2);
    expect(result.first[0].body.value).toBe("Overall feedback");
    expect(result.first[0].target.selector).toBeUndefined();
    expect(result.first[1].body.value).toBe("Selection note");
    expect(result.first[1].target.selector).toBeDefined();
  });

  test("handles cancelled exit", () => {
    const data: SubmissionData = {
      global: "",
      files: [],
    };

    const result = formatOutput(data, {
      title: "Review", prompt: "p", duration_ms: 500, exit: "cancelled",
    });

    expect(result.meta.exit).toBe("cancelled");
    expect(result.total).toBe(0);
    expect(result.first).toHaveLength(0);
  });

  test("every annotation has required W3C fields", () => {
    const data: SubmissionData = {
      files: [
        { file: "a.md", response: "Fix", annotations: [] },
        { file: "b.md", response: "", annotations: [{ exact: "x", prefix: "", suffix: "", text: "note" }] },
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    for (const ann of result.first) {
      expect(ann.id).toBeTruthy();
      expect(ann.id).toMatch(/^ann-\d+$/);
      expect(ann.type).toBe("Annotation");
      expect(ann.motivation).toBe("commenting");
      expect(ann.body.type).toBe("TextualBody");
      expect(ann.body.value).toBeTruthy();
      expect(ann.target.source).toBeTruthy();
    }
  });

  test("filters out empty selection annotations", () => {
    const data: SubmissionData = {
      files: [
        {
          file: "doc.md",
          response: "",
          annotations: [
            { exact: "real", prefix: "", suffix: "", text: "" },
            { exact: "real2", prefix: "", suffix: "", text: "Has text" },
          ],
        },
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    expect(result.total).toBe(1);
    expect(result.first[0].body.value).toBe("Has text");
  });

  test("generates unique IDs for each annotation", () => {
    const data: SubmissionData = {
      files: [
        { file: "a.md", response: "One", annotations: [] },
        { file: "b.md", response: "Two", annotations: [] },
        { file: "c.md", response: "", annotations: [
          { exact: "x", prefix: "", suffix: "", text: "Three" },
        ]},
      ],
    };

    const result = formatOutput(data, {
      title: "t", prompt: "p", duration_ms: 0, exit: "submitted",
    });

    const ids = result.first.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length); // all unique
  });

  test("multiple calls produce independent IDs", () => {
    const data: SubmissionData = {
      files: [{ file: "a.md", response: "X", annotations: [] }],
    };

    const r1 = formatOutput(data, { title: "t", prompt: "p", duration_ms: 0, exit: "submitted" });
    const r2 = formatOutput(data, { title: "t", prompt: "p", duration_ms: 0, exit: "submitted" });

    expect(r1.first[0].id).toBe("ann-1");
    expect(r2.first[0].id).toBe("ann-1");
  });
});
