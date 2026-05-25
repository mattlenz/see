// ─── Types shared between server and client ────────────────────────────────

export interface FileAnnotation {
  exact: string;
  prefix: string;
  suffix: string;
  text: string;
}

export interface SubmissionData {
  global?: string;
  files: Array<{
    file: string;
    response: string;
    annotations?: FileAnnotation[];
  }>;
}

export interface ConfigResponse {
  title: string;
  prompt: string;
  entries: Array<{
    originalName: string;
    type: "markdown" | "code" | "image";
  }>;
}
