# see

A blocking CLI that opens files in a web surface, collects human
response, and writes W3C AnnotationCollection JSON to stdout
for agent consumption.

## Usage

```
see <file> [...files] [options]

see proposal.md screenshot.png --title "Review" --prompt "Thoughts?" > output.json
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

Markdown (`.md`, `.txt`) — rendered via `marked`, with box selection for annotations.
Code files (`.ts`, `.py`, etc.) — displayed as preformatted text.
Images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`) — displayed as-is (annotation coming).

## Interaction

- **Click** a paragraph, heading, or list item to toggle selection
- **Click** anywhere outside content to clear all selections
- **Drag** a box across content to multi-select (like macOS desktop icon select)
- Live preview (light blue) as you drag; confirmed selections (darker blue)
- **Global response** textarea in the fixed bottom bar
- **Submit** button + **Cancel** button (exit code 3)
- Tab auto-closes after submit or cancel

## Output

W3C AnnotationCollection JSON:

```json
{
  "@context": "https://www.w3.org/ns/anno.jsonld",
  "type": "AnnotationCollection",
  "total": 2,
  "first": [
    {
      "id": "ann-1",
      "type": "Annotation",
      "motivation": "commenting",
      "body": {
        "type": "TextualBody",
        "value": "Section 3 needs more detail.",
        "purpose": "commenting"
      },
      "target": { "source": "proposal.md" }
    },
    {
      "id": "ann-2",
      "type": "Annotation",
      "motivation": "commenting",
      "body": {
        "type": "TextualBody",
        "value": "Font too small.",
        "purpose": "commenting"
      },
      "target": {
        "source": "screenshot.png",
        "selector": {
          "type": "TextQuoteSelector",
          "prefix": "before the selected text ",
          "exact": "selected text content",
          "suffix": " after the selected text"
        }
      }
    }
  ],
  "global": "Overall it looks good.",
  "meta": {
    "title": "Review",
    "prompt": "Thoughts?",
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

## Requires

[Bun](https://bun.sh) v1.1+

## Development

```bash
bun run src/index.ts file.md
bun test           # 40 tests
bun run compile    # → single binary
```
