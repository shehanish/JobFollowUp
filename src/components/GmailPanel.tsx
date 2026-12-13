"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { useState } from "react";

type Props = {
  onSynced: () => void;
  gmailConnected?: boolean | null;
};

const GMAIL_SIGN_IN = {
  prompt: "consent",
  access_type: "offline",
  scope: "openid email profile https://www.googleapis.com/auth/gmail.readonly",
};

export function GmailPanel({ onSynced, gmailConnected }: Props) {
  const { data: session, status } = useSession();
  const connected =
    status === "authenticated" && (gmailConnected === undefined || gmailConnected === null ? true : gmailConnected);

  return (
    <div className="card card-pad">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
          <path fill="#EA4335" d="M3 6.5 12 13l9-6.5V18a2 2 0 0 1-2 2h-2V10.3L12 14l-5-3.7V20H5a2 2 0 0 1-2-2V6.5z" />
          <path fill="#C5221F" d="M21 6.5 12 13 3 6.5V6a2 2 0 0 1 3.2-1.6L12 8.6l5.8-4.2A2 2 0 0 1 21 6v.5z" />
        </svg>
        <h2 className="card-title">Gmail sync</h2>
      </div>

      <div className="gmail-status">
        <span className={`status-dot${connected ? "" : " off"}`} />
        {connected ? `Connected as ${session.user?.email}` : "Not connected"}
      </div>

      {connected ? (
        <SyncForm onSynced={onSynced} />
      ) : (
        <>
          <p className="card-sub" style={{ margin: "10px 0 12px" }}>
            Import application confirmations, rejections and interview invites for a date range you choose.
          </p>
          <button
            className="btn btn-secondary btn-block"
            onClick={() => signIn("google", { callbackUrl: "/app" }, GMAIL_SIGN_IN)}
          >
            Connect Gmail
          </button>
        </>
      )}
    </div>
  );
}

function isoDaysAgo(days: number) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function SyncForm({ onSynced }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [syncFrom, setSyncFrom] = useState(() => isoDaysAgo(30));
  const [syncTo, setSyncTo] = useState(() => isoDaysAgo(0));

  const canSync = Boolean(syncFrom && syncTo && syncFrom <= syncTo);

  async function sync() {
    if (!canSync) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/gmail/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: syncFrom, to: syncTo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");

      const found = [
        data.applications && `${data.applications} confirmations`,
        data.rejections && `${data.rejections} rejections`,
        data.interviews && `${data.interviews} interviews`,
        data.offers && `${data.offers} offers`,
      ].filter(Boolean);
      let text = "No job emails found in this period.";
      if (data.jobEmails) text = `Found ${found.join(", ")}. ${data.created} new, ${data.updated} updated.`;
      else if (data.alreadySynced) text = `Up to date. All ${data.alreadySynced} job emails in this period are already imported.`;
      setMessage({ text, error: false });
      onSynced();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Sync failed", error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="date-pair">
        <div className="mini-field">
          <label htmlFor="sync-from">From</label>
          <input
            id="sync-from"
            type="date"
            value={syncFrom}
            max={syncTo || undefined}
            onChange={(e) => setSyncFrom(e.target.value)}
          />
        </div>
        <div className="mini-field">
          <label htmlFor="sync-to">To</label>
          <input
            id="sync-to"
            type="date"
            value={syncTo}
            min={syncFrom || undefined}
            onChange={(e) => setSyncTo(e.target.value)}
          />
        </div>
      </div>
      <button className="btn btn-primary btn-block" disabled={busy || !canSync} onClick={sync}>
        {busy ? "Reading your inbox…" : "Sync job emails"}
      </button>
      {message && <div className={`sync-result${message.error ? " error" : ""}`}>{message.text}</div>}
      <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
        <button className="link-btn" onClick={() => signIn("google", { callbackUrl: "/app" }, GMAIL_SIGN_IN)}>
          Reconnect
        </button>
        <button className="link-btn" onClick={() => signOut({ callbackUrl: "/" })}>
          Disconnect
        </button>
      </div>
    </>
  );
}
