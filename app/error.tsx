"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20 }}>
      <section
        style={{
          width: "min(680px, 100%)",
          border: "1px solid #d1d5db",
          borderRadius: 12,
          background: "#fff",
          padding: 16,
        }}
      >
        <h1 style={{ margin: 0, fontSize: 20 }}>Frontend Error</h1>
        <p style={{ color: "#6b7280" }}>A runtime error happened in the UI.</p>
        <pre
          style={{
            marginTop: 10,
            background: "#111827",
            color: "#e5e7eb",
            borderRadius: 8,
            padding: 10,
            overflow: "auto",
            whiteSpace: "pre-wrap",
          }}
        >
          {error?.message || "Unknown error"}
        </pre>
        <button
          onClick={reset}
          style={{
            marginTop: 10,
            border: 0,
            borderRadius: 8,
            background: "#0f766e",
            color: "#fff",
            padding: "8px 12px",
            cursor: "pointer",
          }}
        >
          Retry
        </button>
      </section>
    </main>
  );
}
