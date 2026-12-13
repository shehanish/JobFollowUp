"use client";

import { format } from "date-fns";
import { useEffect, useState } from "react";
import {
  CompanyLogo,
  followUpHint,
  sourceLabel,
  statusView,
  StatusPill,
  UNKNOWN_ROLE,
  type AppRow,
  type GmailEventRow,
} from "./ui";

type Props = {
  app: AppRow;
  onClose: () => void;
  onEdit: (app: AppRow) => void;
  onDelete: (id: string) => void;
  onChanged: () => void;
};

const STATUS_OPTIONS = ["APPLIED", "NEED_FOLLOW_UP", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"];

const EVENT_LABEL: Record<string, string> = {
  APPLIED: "Application confirmed",
  INTERVIEW: "Interview / assessment invite",
  OFFER: "Offer received",
  REJECTED: "Rejection received",
};

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <div className="fact-label">{label}</div>
      <div className={`fact-value${value ? "" : " muted"}`}>{value || "Not added"}</div>
    </div>
  );
}

export function JobDrawer({ app, onClose, onEdit, onDelete, onChanged }: Props) {
  const [events, setEvents] = useState<GmailEventRow[]>([]);
  const [notes, setNotes] = useState(app.notes ?? "");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/applications/${app.id}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setEvents(data.events ?? []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [app.id, app.lastResponseAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function patch(body: Record<string, unknown>) {
    await fetch(`/api/applications/${app.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    onChanged();
  }

  async function saveNotes() {
    if (notes === (app.notes ?? "")) return;
    await patch({ notes: notes || null });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  const hint = followUpHint(app);
  const unknown = app.jobTitle === UNKNOWN_ROLE;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={`${app.jobTitle} at ${app.company}`}>
        <div className="drawer-head" style={{ position: "relative" }}>
          <button className="btn btn-ghost btn-sm drawer-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
          <CompanyLogo name={app.company} large />
          <div className="drawer-title" style={unknown ? { color: "var(--text-2)" } : undefined}>
            {unknown ? "Role not specified" : app.jobTitle}
          </div>
          <div className="drawer-company">{app.company}</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
            <StatusPill status={app.displayStatus} />
            {hint && (
              <span className={`followup-hint${hint.urgent ? " urgent" : ""}`}>{hint.text}</span>
            )}
          </div>
          <div className="drawer-actions">
            <select
              className="status-select"
              value={app.status}
              onChange={(e) => patch({ status: e.target.value })}
              aria-label="Change status"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {statusView(s).label}
                </option>
              ))}
            </select>
            <button className="btn btn-secondary btn-sm" onClick={() => onEdit(app)}>
              Edit details
            </button>
            {app.jobUrl && /^https?:\/\//i.test(app.jobUrl) && (
              <a
                className="btn btn-ghost btn-sm"
                href={app.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View posting ↗
              </a>
            )}
          </div>
        </div>

        <div className="drawer-body">
          <section className="section">
            <h3>Details</h3>
            <div className="facts">
              <Fact label="Applied on" value={format(new Date(app.appliedAt), "d MMM yyyy")} />
              <Fact
                label="Last response"
                value={app.lastResponseAt ? format(new Date(app.lastResponseAt), "d MMM yyyy") : null}
              />
              <Fact label="Salary" value={app.salary} />
              <Fact label="Location" value={app.location} />
              <Fact label="Commute from home" value={app.commuteText} />
              <Fact label="Source" value={sourceLabel(app.source).replace(/^via /, "")} />
            </div>
          </section>

          <section className="section">
            <h3>Notes</h3>
            <textarea
              className="notes-box"
              placeholder="Recruiter name, next steps, interview prep…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={saveNotes}
            />
            <div className="saved-note">{saved ? "Saved" : ""}</div>
          </section>

          {events.length > 0 && (
            <section className="section">
              <h3>Email activity</h3>
              <ul className="timeline">
                {events.map((ev) => (
                  <li key={ev.id}>
                    <span className="timeline-dot" style={{ background: statusView(ev.kind).color }} />
                    <div className="timeline-kind">
                      {EVENT_LABEL[ev.kind] ?? ev.kind}
                      <span className="timeline-date">{format(new Date(ev.receivedAt), "d MMM yyyy")}</span>
                    </div>
                    <div className="timeline-subject">{ev.subject}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {app.description && (
            <section className="section">
              <h3>About the job</h3>
              <div className="description">{app.description}</div>
            </section>
          )}

          <section className="section">
            <button
              className="btn btn-danger btn-sm"
              onClick={() => {
                onDelete(app.id);
              }}
            >
              Delete application
            </button>
          </section>
        </div>
      </aside>
    </>
  );
}
