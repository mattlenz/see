export class HelpError extends Error {
  constructor() {
    super("help");
    this.name = "HelpError";
  }
}

export interface CliOptions {
  files: string[];
  title: string;
  prompt: string;
  out?: string;
  port?: number;
  noOpen: boolean;
}

/**
 * Parse CLI arguments. Throws on invalid input.
 */
export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    files: [],
    title: "see",
    prompt: "Add your response",
    noOpen: false,
  };

  let i = 2;
  while (i < argv.length) {
    const arg = argv[i];
    switch (arg) {
      case "--title": {
        const value = argv[++i];
        if (!value || value.startsWith("-")) {
          throw new Error("--title requires a value");
        }
        options.title = value;
        i++;
        break;
      }
      case "--prompt": {
        const value = argv[++i];
        if (!value || value.startsWith("-")) {
          throw new Error("--prompt requires a value");
        }
        options.prompt = value;
        i++;
        break;
      }
      case "--out":
      case "-o": {
        const value = argv[++i];
        if (!value || value.startsWith("-")) {
          throw new Error("--out requires a value");
        }
        options.out = value;
        i++;
        break;
      }
      case "--port":
      case "-p": {
        const value = argv[++i];
        const port = parseInt(value, 10);
        if (isNaN(port) || port < 1 || port > 65535) {
          throw new Error("--port must be a number between 1 and 65535");
        }
        options.port = port;
        i++;
        break;
      }
      case "--no-open":
        options.noOpen = true;
        i++;
        break;
      case "--help":
      case "-h":
        throw new HelpError();
      default: {
        if (!arg.startsWith("-")) {
          options.files.push(arg);
          i++;
        } else {
          throw new Error(`unknown option: ${arg}`);
        }
      }
    }
  }

  return options;
}
