"use client";

import { useState } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
};

export function ImportUrlModal({ open, onClose, onImported }: Props) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);

  if (!open) return null;

  async function previewJob() {
    setLoading(true);
    setError(null);
    setPreview(null);
    try {
      const res = await fetch("/api/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, save: false }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  }

  async function saveJob() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, save: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setUrl("");
      setPreview(null);
      onImported();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal fade-up" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.45rem" }}>Add from job link</h2>
            <p style={{ margin: "0.35rem 0 0", color: "var(--text-2)", fontSize: "0.92rem" }}>
              Paste a LinkedIn, company career page, or other job URL. Details are extracted
              automatically.
            </p>
          </div>
          <button className="btn btn-ghost btn-sm" type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="field" style={{ marginTop: "1rem" }}>
          <label>Job posting URL</label>
          <input
            type="url"
            placeholder="https://www.linkedin.com/jobs/view/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.85rem" }}>
          <button className="btn btn-secondary" type="button" disabled={!url || loading} onClick={previewJob}>
            Preview details
          </button>
          <button className="btn btn-primary" type="button" disabled={!url || loading} onClick={saveJob}>
            {loading ? "Working…" : "Import into tracker"}
          </button>
        </div>

        {error && (
          <p style={{ color: "var(--red)", marginTop: "0.85rem", fontSize: "0.9rem" }}>{error}</p>
        )}

        {preview && (
          <div
            className="panel"
            style={{ marginTop: "1rem", padding: "1rem", background: "#f8fbfa" }}
          >
            <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
              {String(preview.jobTitle)} · {String(preview.company)}
            </div>
            <div style={{ color: "var(--text-2)", marginTop: "0.35rem", fontSize: "0.9rem" }}>
              {[preview.location, preview.salary, preview.commuteText]
                .filter(Boolean)
                .map(String)
                .join(" · ")}
            </div>
            {preview.description ? (
              <p style={{ marginTop: "0.75rem", fontSize: "0.9rem", lineHeight: 1.5 }}>
                {String(preview.description).slice(0, 360)}
                {String(preview.description).length > 360 ? "…" : ""}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
