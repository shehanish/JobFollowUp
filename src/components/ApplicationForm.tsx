"use client";

import { useState } from "react";
import { APPLICATION_STATUSES, STATUS_LABELS } from "@/lib/constants";

export type ApplicationFormValues = {
  company: string;
  jobTitle: string;
  status: string;
  salary: string;
  notes: string;
  location: string;
  companyAddress: string;
  appliedAt: string;
  jobUrl: string;
  description: string;
};

function emptyValues(): ApplicationFormValues {
  return {
    company: "",
    jobTitle: "",
    status: "APPLIED",
    salary: "",
    notes: "",
    location: "",
    companyAddress: "",
    appliedAt: "",
    jobUrl: "",
    description: "",
  };
}

type Props = {
  open: boolean;
  title: string;
  initial?: Partial<ApplicationFormValues> | null;
  onClose: () => void;
  onSubmit: (values: ApplicationFormValues) => Promise<void>;
};

export function ApplicationForm(props: Props) {
  return props.open ? <ApplicationFormBody {...props} /> : null;
}

function ApplicationFormBody({ title, initial, onClose, onSubmit }: Props) {
  const [values, setValues] = useState<ApplicationFormValues>(() => ({
    ...emptyValues(),
    appliedAt: new Date().toISOString().slice(0, 10),
    ...initial,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit(values);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  function set<K extends keyof ApplicationFormValues>(key: K, value: ApplicationFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal fade-up" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.45rem" }}>{title}</h2>
          <button className="btn btn-ghost btn-sm" type="button" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: "1.1rem", display: "grid", gap: "0.85rem" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem" }}>
            <div className="field">
              <label>Company</label>
              <input required value={values.company} onChange={(e) => set("company", e.target.value)} />
            </div>
            <div className="field">
              <label>Job title</label>
              <input required value={values.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.85rem" }}>
            <div className="field">
              <label>Status</label>
              <select value={values.status} onChange={(e) => set("status", e.target.value)}>
                {APPLICATION_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Salary</label>
              <input
                placeholder="e.g. €55k – €65k"
                value={values.salary}
                onChange={(e) => set("salary", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Applied on</label>
              <input
                type="date"
                required
                value={values.appliedAt}
                onChange={(e) => set("appliedAt", e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem" }}>
            <div className="field">
              <label>Location / city</label>
              <input
                placeholder="Berlin, Germany"
                value={values.location}
                onChange={(e) => set("location", e.target.value)}
              />
            </div>
            <div className="field">
              <label>Company address (for commute)</label>
              <input
                placeholder="Street, city — commute from Dolgenseestraße 13"
                value={values.companyAddress}
                onChange={(e) => set("companyAddress", e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label>Job URL</label>
            <input
              type="url"
              placeholder="https://..."
              value={values.jobUrl}
              onChange={(e) => set("jobUrl", e.target.value)}
            />
          </div>

          <div className="field">
            <label>Notes</label>
            <textarea
              rows={3}
              placeholder="Recruiter name, next steps, reminders..."
              value={values.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </div>

          <div className="field">
            <label>Job description</label>
            <textarea
              rows={4}
              placeholder="Paste or keep scraped description"
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>

          {error && (
            <p style={{ color: "var(--red)", margin: 0, fontSize: "0.9rem" }}>{error}</p>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Save application"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
