"use client";

import { useState } from "react";

export function AccessRequestForm() {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    setBusy(true);
    setError(null);
    setSent(false);

    try {
      const res = await fetch("/api/access-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, website }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not send request.");
      }
      setSent(true);
      setEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="access-card" aria-labelledby="access-request-title">
      <h2 id="access-request-title">Want to use the app?</h2>
      <p className="access-copy">
        Send us your preferred email address for tracking job applications with Gmail.
      </p>

      <form className="access-form" onSubmit={handleSubmit}>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@gmail.com"
          aria-label="Preferred Gmail address"
          autoComplete="email"
        />
        <input
          type="text"
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="access-honeypot"
        />
        <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
          {busy ? "Sending…" : "Send"}
        </button>
      </form>

      {sent && <p className="access-msg ok">Sent. We&apos;ll enable access for your email soon.</p>}
      {error && <p className="access-msg error">{error}</p>}

      <p className="access-manual">
        Don&apos;t want to connect Gmail? You can always add and track applications manually.
      </p>
    </section>
  );
}
