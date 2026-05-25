import { useCallback, useEffect, useState } from "react";
import { api } from "./client";

interface Config {
  title: string;
  prompt: string;
  entries: { originalName: string; type: string }[];
}

export function App() {
  const [config, setConfig] = useState<Config | null>(null);

  useEffect(() => {
    api.config.get().then(({ data }) => {
      if (data) setConfig(data);
    });
  }, []);

  // Tab close → cancel (sendBeacon is reliable on unload)
  useEffect(() => {
    const onUnload = () => {
      navigator.sendBeacon("/cancel", "");
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  if (!config) {
    return <div style={{ padding: "2rem", fontFamily: "system-ui" }}>Loading…</div>;
  }

  return (
    <main
      style={{
        maxWidth: 960,
        margin: "0 auto",
        padding: "2rem 1rem 6rem",
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        color: "#1f2328",
        lineHeight: 1.6,
      }}
    >
      <header style={{ marginBottom: "2rem" }}>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 600 }}>{config.title}</h1>
        <p style={{ color: "#656d76", fontSize: "1rem" }}>{config.prompt}</p>
      </header>

      {config.entries.map((entry) => (
        <section
          key={entry.originalName}
          style={{ marginBottom: "2rem", position: "relative" }}
        >
          <h2
            style={{
              fontSize: "0.85rem",
              fontWeight: 600,
              color: "#656d76",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              marginBottom: "0.75rem",
              paddingBottom: "0.5rem",
              borderBottom: "1px solid #e1e4e8",
              fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, monospace",
            }}
          >
            {entry.originalName}
          </h2>

          <FileViewer entry={entry} />

          <textarea
            data-file={entry.originalName}
            placeholder="Add your response for this file…"
            style={{
              width: "100%",
              minHeight: 60,
              border: "none",
              borderBottom: "1px solid #d0d7de",
              marginTop: "0.75rem",
              fontFamily: "inherit",
              fontSize: "0.9rem",
              resize: "vertical",
              outline: "none",
            }}
          />
        </section>
      ))}

      <BottomBar config={config} />
    </main>
  );
}

function FileViewer({ entry }: { entry: Config["entries"][number] }) {
  if (entry.type === "image") {
    return (
      <img
        src={`/files/${entry.originalName}`}
        alt={entry.originalName}
        style={{ maxWidth: "100%", height: "auto" }}
      />
    );
  }
  if (entry.type === "code") {
    return <CodeFile name={entry.originalName} />;
  }
  return <MarkdownFile name={entry.originalName} />;
}

function CodeFile({ name }: { name: string }) {
  const [text, setText] = useState("Loading…");
  useEffect(() => {
    fetch(`/files/${name}`)
      .then((r) => r.text())
      .then(setText)
      .catch(() => setText("Failed to load"));
  }, [name]);
  return (
    <div style={{ background: "#f6f8fa", padding: "1rem", overflowX: "auto", borderRadius: 4 }}>
      <pre style={{ margin: 0, fontSize: "0.85rem", lineHeight: 1.45 }}>
        <code>{text}</code>
      </pre>
    </div>
  );
}

function MarkdownFile({ name }: { name: string }) {
  const [html, setHtml] = useState("<em>Loading…</em>");
  useEffect(() => {
    fetch(`/files/${name}`)
      .then((r) => r.text())
      .then((text) => {
        const escaped = text
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        setHtml(
          `<pre style="white-space:pre-wrap;font-family:inherit;font-size:0.95rem">${escaped}</pre>`,
        );
      })
      .catch(() => setHtml('<p style="color:#cf222e">Failed to load</p>'));
  }, [name]);
  return <div style={{ fontSize: "0.95rem" }} dangerouslySetInnerHTML={{ __html: html }} />;
}

function BottomBar({ config }: { config: Config }) {
  const [globalResponse, setGlobalResponse] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "submitted" | "cancelled">("idle");

  async function handleSubmit() {
    setStatus("submitting");
    const fileInputs = document.querySelectorAll<HTMLTextAreaElement>("textarea[data-file]");
    const files = Array.from(fileInputs).map((ta) => ({
      file: ta.dataset.file!,
      response: ta.value,
      annotations: [] as Array<{ exact: string; prefix: string; suffix: string; text: string }>,
    }));
    await api.submit.post({ global: globalResponse, files });
    setStatus("submitted");
    setTimeout(() => window.close(), 3000);
  }

  async function handleCancel() {
    setStatus("cancelled");
    await api.cancel.post();
    setTimeout(() => window.close(), 2000);
  }

  if (status === "submitted") {
    return (
      <ThankYouPage
        icon="✓"
        title="Response submitted"
        subtitle="This tab will close shortly..."
      />
    );
  }
  if (status === "cancelled") {
    return (
      <ThankYouPage
        icon="✕"
        title="Cancelled"
        subtitle="No response submitted."
        iconColor="#656d76"
      />
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        background: "#fff",
        borderTop: "1px solid #e1e4e8",
        padding: "0.75rem 1rem",
        display: "flex",
        gap: "0.75rem",
        alignItems: "flex-start",
        maxWidth: 960,
        margin: "0 auto",
      }}
    >
      <textarea
        id="global-response"
        placeholder="Global response…"
        value={globalResponse}
        onChange={(e) => setGlobalResponse(e.target.value)}
        rows={1}
        style={{
          flex: 1,
          minHeight: 36,
          maxHeight: 80,
          padding: "0.35rem 0",
          border: "none",
          borderBottom: "1px solid #d0d7de",
          fontFamily: "inherit",
          fontSize: "0.9rem",
          outline: "none",
          resize: "none",
        }}
      />
      <button
        onClick={handleCancel}
        disabled={status === "submitting"}
        style={{
          flexShrink: 0,
          background: "transparent",
          color: "#656d76",
          border: "1px solid #d0d7de",
          borderRadius: 6,
          padding: "0.5rem 1rem",
          fontSize: "0.9rem",
          fontWeight: 500,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        Cancel
      </button>
      <button
        onClick={handleSubmit}
        disabled={status === "submitting"}
        style={{
          flexShrink: 0,
          background: status === "submitting" ? "#73a8e6" : "#0969da",
          color: "#fff",
          border: "none",
          borderRadius: 6,
          padding: "0.5rem 1.25rem",
          fontSize: "0.9rem",
          fontWeight: 500,
          cursor: status === "submitting" ? "not-allowed" : "pointer",
          whiteSpace: "nowrap",
        }}
      >
        {status === "submitting" ? "Submitting…" : "Submit"}
      </button>
    </div>
  );
}

function ThankYouPage({
  icon,
  title,
  subtitle,
  iconColor,
}: {
  icon: string;
  title: string;
  subtitle: string;
  iconColor?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "60vh",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: "4rem", marginBottom: "1rem", color: iconColor || "#0969da" }}>
        {icon}
      </div>
      <h1 style={{ fontSize: "2rem", fontWeight: 600 }}>{title}</h1>
      <p style={{ color: "#656d76", marginTop: "0.5rem" }}>{subtitle}</p>
    </div>
  );
}
