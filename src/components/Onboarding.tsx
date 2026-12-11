"use client";

import { useState } from "react";

type Props = {
  initialAddress: string;
  onDone: (homeAddress: string) => void;
};

export function Onboarding({ initialAddress, onDone }: Props) {
  const [homeAddress, setHomeAddress] = useState(initialAddress);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish() {
    if (!homeAddress.trim()) {
      setError("Add the address you commute from.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeAddress: homeAddress.trim(), onboarded: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save");
      onDone(data.homeAddress ?? homeAddress.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-labelledby="onboard-title">
        <h2 id="onboard-title">Welcome to Followup</h2>
        <p className="card-sub" style={{ margin: "8px 0 20px" }}>
          Set your home address so we can estimate commute times. You can connect Gmail next and sync
          only the dates you choose.
        </p>
        <div className="field">
          <label htmlFor="home-address">Home address</label>
          <input
            id="home-address"
            value={homeAddress}
            onChange={(e) => setHomeAddress(e.target.value)}
            placeholder="Street, city, country"
            autoFocus
          />
        </div>
        {error && <p style={{ color: "var(--red)", fontSize: 13 }}>{error}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          <button className="btn btn-primary" disabled={saving} onClick={finish}>
            {saving ? "Saving…" : "Continue to my applications"}
          </button>
        </div>
      </div>
    </div>
  );
}
