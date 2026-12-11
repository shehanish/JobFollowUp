"use client";

import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import { useEffect, useState } from "react";

const GMAIL_SIGN_IN = {
  prompt: "consent",
  access_type: "offline",
  scope: "openid email profile https://www.googleapis.com/auth/gmail.readonly",
};

type Me = {
  name: string | null;
  email: string | null;
  homeAddress: string | null;
  gmailConnected: boolean;
};

export function SettingsPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [homeAddress, setHomeAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/me")
      .then((r) => r.json())
      .then((data) => {
        setMe(data);
        setHomeAddress(data.homeAddress ?? "");
      });
  }, []);

  async function saveAddress() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeAddress: homeAddress.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save");
      setMe((m) => (m ? { ...m, homeAddress: data.homeAddress } : m));
      setMessage("Saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    if (
      !confirm(
        "Delete your Followup account and all applications permanently? This cannot be undone."
      )
    ) {
      return;
    }
    const res = await fetch("/api/me", { method: "DELETE" });
    if (!res.ok) {
      setError("Could not delete account");
      return;
    }
    await signOut({ callbackUrl: "/" });
  }

  return (
    <div className="settings-page">
      <header className="settings-head">
        <Link href="/app" className="link-btn">
          ← Back to applications
        </Link>
        <h1>Settings</h1>
      </header>

      <section className="card card-pad">
        <h2 className="card-title">Profile</h2>
        <p className="card-sub">{me?.name}</p>
        <p className="card-sub">{me?.email}</p>
      </section>

      <section className="card card-pad">
        <h2 className="card-title">Home address</h2>
        <p className="card-sub" style={{ marginBottom: 12 }}>
          Used to estimate commute time for each application.
        </p>
        <div className="field">
          <label htmlFor="settings-home">Address</label>
          <input
            id="settings-home"
            value={homeAddress}
            onChange={(e) => setHomeAddress(e.target.value)}
            placeholder="Street, city, country"
          />
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
          <button className="btn btn-primary btn-sm" disabled={saving} onClick={saveAddress}>
            {saving ? "Saving…" : "Save address"}
          </button>
          {message && <span className="saved-note">{message}</span>}
          {error && <span style={{ color: "var(--red)", fontSize: 12 }}>{error}</span>}
        </div>
      </section>

      <section className="card card-pad">
        <h2 className="card-title">Gmail</h2>
        <p className="card-sub" style={{ marginBottom: 12 }}>
          {me?.gmailConnected
            ? "Connected with read-only access. Sync only runs for dates you choose."
            : "Not connected. Connect to import application emails."}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => signIn("google", { callbackUrl: "/app/settings" }, GMAIL_SIGN_IN)}
          >
            {me?.gmailConnected ? "Reconnect Gmail" : "Connect Gmail"}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => signOut({ callbackUrl: "/" })}>
            Sign out
          </button>
        </div>
      </section>

      <section className="card card-pad">
        <h2 className="card-title">Danger zone</h2>
        <p className="card-sub" style={{ marginBottom: 12 }}>
          Permanently delete your account, applications and synced email events.
        </p>
        <button className="btn btn-danger btn-sm" onClick={deleteAccount}>
          Delete account
        </button>
      </section>
    </div>
  );
}
