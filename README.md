# see

A blocking CLI that opens files in a web surface, collects human
response, and writes JSON to stdout for agent consumption.

## Usage

```
see <file> [...files] [options]

see proposal.md screenshot.png --title "Review" --prompt "Thoughts?" > feedback.json
```

## Options

| Flag | Default | Description |
|---|---|---|
| `--title` | `"see"` | Page title |
| `--prompt` | `"Add your response"` | Instruction shown to user |
| `--out`, `-o` | none | Also write JSON to file |
| `--port`, `-p` | random | Preferred port |
| `--no-open` | false | Print URL, don't open browser |

## Input

Markdown (`.md`, `.txt`) and images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`).

## Output (v0)

```json
{
  "title": "Review",
  "prompt": "Thoughts?",
  "global": "Overall it looks good.",
  "files": [
    { "file": "proposal.md", "response": "Section 3 needs more detail." },
    { "file": "screenshot.png", "response": "Font too small." }
  ],
  "meta": {
    "duration_ms": 125432,
    "exit": "submitted"
  }
}
```

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Submitted |
| 1 | Invalid input / file not found |
| 2 | Server failed |
| 3 | Cancelled |

## Direction

`see` is evolving toward the **W3C Web Annotation Data Model**
as its output schema — the current per-file `response` strings will
become structured `Annotation` objects with `TextQuoteSelector`
and `FragmentSelector` targets.

## Requires

[Bun](https://bun.sh) v1.1+

## Development

```bash
bun run src/index.ts file.md
bun test
bun run compile  # → single binary
```
