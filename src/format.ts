import { readFileSync } from "fs";

// ─── W3C Annotation types (subset) ──────────────────────────────────────────

export interface AnnotationBody {
  type: "TextualBody";
  value: string;
  purpose: string;
}

export interface TextQuoteSelector {
  type: "TextQuoteSelector";
  prefix: string;
  exact: string;
  suffix: string;
}

export interface AnnotationTarget {
  source: string;
  selector?: TextQuoteSelector;
}

export interface Annotation {
  id: string;
  type: "Annotation";
  motivation: string;
  body: AnnotationBody;
  target: AnnotationTarget;
}

export interface W3COutput {
  "@context": string;
  type: "AnnotationCollection";
  label: string;
  generated: string;
  total: number;
  first: Annotation[];
  global: string;
  meta: {
    title: string;
    prompt: string;
    duration_ms: number;
    exit: "submitted" | "cancelled";
  };
}

// ─── Internal data from server ──────────────────────────────────────────────

export interface SubmissionData {
  global?: string;
  files: Array<{ file: string; response: string }>;
}

// ─── Output formatting ──────────────────────────────────────────────────────

let annotationCounter = 0;

function nextId(): string {
  return `ann-${++annotationCounter}`;
}

/**
 * Convert a submission into W3C AnnotationCollection JSON.
 */
export function formatOutput(
  data: SubmissionData,
  meta: {
    title: string;
    prompt: string;
    duration_ms: number;
    exit: "submitted" | "cancelled";
  },
): W3COutput {
  annotationCounter = 0;

  const annotations: Annotation[] = data.files
    .filter((f) => f.response.trim().length > 0)
    .map((f) => ({
      id: nextId(),
      type: "Annotation",
      motivation: "commenting",
      body: {
        type: "TextualBody",
        value: f.response,
        purpose: "commenting",
      },
      target: {
        source: f.file,
      },
    }));

  return {
    "@context": "https://www.w3.org/ns/anno.jsonld",
    type: "AnnotationCollection",
    label: meta.title,
    generated: new Date().toISOString(),
    total: annotations.length,
    first: annotations,
    global: data.global || "",
    meta: {
      title: meta.title,
      prompt: meta.prompt,
      duration_ms: meta.duration_ms,
      exit: meta.exit,
    },
  };
}
