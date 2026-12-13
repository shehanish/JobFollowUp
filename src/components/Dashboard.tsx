"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApplicationForm, type ApplicationFormValues } from "./ApplicationForm";
import { GmailPanel } from "./GmailPanel";
import { ImportUrlModal } from "./ImportUrlModal";
import { JobDrawer } from "./JobDrawer";
import { JobList } from "./JobList";
import { Onboarding } from "./Onboarding";
import { SearchIcon, statusView, type AppRow } from "./ui";

type FilterKey = "all" | "waiting" | "followup" | "interview" | "offer" | "rejected";

const FILTERS: Array<{ key: FilterKey; label: string; status?: string }> = [
  { key: "all", label: "All applications" },
  { key: "waiting", label: "Awaiting reply", status: "APPLIED" },
  { key: "followup", label: "Need follow-up", status: "NEED_FOLLOW_UP" },
  { key: "interview", label: "Interviewing", status: "INTERVIEW" },
  { key: "offer", label: "Offers", status: "OFFER" },
  { key: "rejected", label: "Not selected", status: "REJECTED" },
];

const STAT_TILES: FilterKey[] = ["waiting", "followup", "interview"];

function matchesFilter(app: AppRow, key: FilterKey) {
  const filter = FILTERS.find((f) => f.key === key);
  return !filter?.status || app.displayStatus === filter.status;
}

function dotColor(key: FilterKey) {
  const status = FILTERS.find((f) => f.key === key)?.status;
  return status ? statusView(status).color : "#16161d";
}

function toFormValues(app: AppRow): ApplicationFormValues {
  return {
    company: app.company,
    jobTitle: app.jobTitle,
    status: app.status,
    salary: app.salary ?? "",
    notes: app.notes ?? "",
    location: app.location ?? "",
    companyAddress: app.companyAddress ?? "",
    appliedAt: app.appliedAt.slice(0, 10),
    jobUrl: app.jobUrl ?? "",
    description: app.description ?? "",
  };
}

function nullable(values: ApplicationFormValues) {
  return {
    ...values,
    salary: values.salary || null,
    notes: values.notes || null,
    location: values.location || null,
    companyAddress: values.companyAddress || null,
    jobUrl: values.jobUrl || null,
    description: values.description || null,
  };
}

export function Dashboard() {
  const { data: session } = useSession();
  const [apps, setApps] = useState<AppRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "company">("newest");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AppRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [homeAddress, setHomeAddress] = useState("");
  const [gmailConnected, setGmailConnected] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/applications");
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      setApps(Array.isArray(data) ? data : []);
    } catch {
      setApps([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/applications")
      .then(async (res) => {
        const text = await res.text();
        return text ? JSON.parse(text) : null;
      })
      .then((data) => {
        if (!cancelled) setApps(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setApps([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    void fetch("/api/me")
      .then(async (r) => {
        if (!r.ok) return null;
        const text = await r.text();
        return text ? JSON.parse(text) : null;
      })
      .then((me) => {
        if (cancelled || !me) return;
        setHomeAddress(me.homeAddress ?? "");
        setNeedsOnboarding(!me.onboarded);
        setGmailConnected(Boolean(me.gmailConnected));
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const result = {} as Record<FilterKey, number>;
    for (const f of FILTERS) result[f.key] = apps.filter((a) => matchesFilter(a, f.key)).length;
    return result;
  }, [apps]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = apps.filter((a) => {
      if (!matchesFilter(a, filter)) return false;
      const day = a.appliedAt.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (!term) return true;
      return [a.jobTitle, a.company, a.location, a.notes].some((v) => v?.toLowerCase().includes(term));
    });
    return list.sort((a, b) => {
      if (sort === "company") return a.company.localeCompare(b.company);
      const diff = a.appliedAt.localeCompare(b.appliedAt);
      return sort === "oldest" ? diff : -diff;
    });
  }, [apps, filter, q, from, to, sort]);

  const heardBack = apps.filter((a) => a.lastResponseAt).length;
  const responseRate = apps.length ? Math.round((heardBack / apps.length) * 100) : 0;
  const selected = apps.find((a) => a.id === selectedId) ?? null;
  const activeFilter = FILTERS.find((f) => f.key === filter)!;
  const user = session?.user;
  const firstName = user?.name?.split(" ")[0];

  const closeDrawer = useCallback(() => setSelectedId(null), []);

  async function createApp(values: ApplicationFormValues) {
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nullable(values)),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to create");
    await load();
  }

  async function updateApp(values: ApplicationFormValues) {
    if (!editing) return;
    const res = await fetch(`/api/applications/${editing.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nullable(values)),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to update");
    await load();
  }

  async function deleteApp(id: string) {
    if (!confirm("Delete this application?")) return;
    await fetch(`/api/applications/${id}`, { method: "DELETE" });
    setSelectedId(null);
    await load();
  }

  function openNewForm() {
    setEditing(null);
    setFormOpen(true);
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M5 12.5l4.5 4.5L19 7.5" stroke="white" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          Followup
        </div>

        <nav aria-label="Filter applications">
          <div className="side-label">Pipeline</div>
          <ul className="nav-list">
            {FILTERS.map((f) => (
              <li key={f.key}>
                <button
                  className={`nav-item${filter === f.key ? " active" : ""}`}
                  onClick={() => setFilter(f.key)}
                >
                  <span className="nav-dot" style={{ background: dotColor(f.key) }} />
                  {f.label}
                  <span className="nav-count">{counts[f.key] ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-bottom">
          <GmailPanel onSynced={load} gmailConnected={gmailConnected} />
          {user && (
            <Link href="/app/settings" className="user-chip" style={{ textDecoration: "none" }}>
              <div className="avatar">
                {user.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.image} alt="" referrerPolicy="no-referrer" />
                ) : (
                  (user.name ?? "?").charAt(0).toUpperCase()
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="name">{user.name}</div>
                <div className="meta">{homeAddress ? homeAddress.split(",")[0] : "Set home address"}</div>
              </div>
            </Link>
          )}
        </div>
      </aside>

      <main className="main">
        <header className="main-head">
          <div>
            <h1>{firstName ? `Hi ${firstName}` : "Your applications"}</h1>
            <p>
              {apps.length
                ? `${apps.length} applications tracked · ${counts.followup} need a follow-up`
                : "Keep every application in one calm place."}
            </p>
          </div>
          <div className="head-actions">
            <div className="search">
              <SearchIcon />
              <input
                placeholder="Search jobs or companies"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search applications"
              />
            </div>
            <button className="btn btn-secondary" onClick={() => setImportOpen(true)}>
              Paste link
            </button>
            <button className="btn btn-primary" onClick={openNewForm}>
              + Add job
            </button>
          </div>
        </header>

        <div className="stats">
          {STAT_TILES.map((key) => (
            <button key={key} className="stat" onClick={() => setFilter(key)}>
              <div className="stat-label">
                <span className="nav-dot" style={{ background: dotColor(key) }} />
                {FILTERS.find((f) => f.key === key)!.label}
              </div>
              <div className="stat-value">{counts[key] ?? 0}</div>
            </button>
          ))}
          <div className="stat static">
            <div className="stat-label">
              <span className="nav-dot" style={{ background: "#12b07a" }} />
              Response rate
            </div>
            <div className="stat-value">{responseRate}%</div>
          </div>
        </div>

        <section className="card" aria-label="Applications">
          <div className="list-header">
            <h2>
              {activeFilter.label}
              <span className="count">{visible.length}</span>
            </h2>
            <div className="list-tools">
              <label className="chip-input">
                From
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="chip-input">
                To
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              <label className="chip-input">
                <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="company">Company A–Z</option>
                </select>
              </label>
              {(from || to) && (
                <button
                  className="link-btn"
                  onClick={() => {
                    setFrom("");
                    setTo("");
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="empty">Loading…</div>
          ) : visible.length ? (
            <JobList apps={visible} selectedId={selectedId} onSelect={(a) => setSelectedId(a.id)} />
          ) : (
            <div className="empty">
              <h2>{apps.length ? "Nothing here yet" : "Start tracking your job search"}</h2>
              <p style={{ margin: "0 0 18px" }}>
                {apps.length
                  ? "No applications match these filters."
                  : "Add a job, paste a job link, or sync Gmail to import your applications."}
              </p>
              {!apps.length && (
                <button className="btn btn-primary" onClick={openNewForm}>
                  + Add your first job
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      {selected && (
        <JobDrawer
          key={selected.id}
          app={selected}
          onClose={closeDrawer}
          onEdit={(app) => {
            setEditing(app);
            setFormOpen(true);
          }}
          onDelete={deleteApp}
          onChanged={load}
        />
      )}

      <ApplicationForm
        open={formOpen}
        title={editing ? "Edit application" : "Add a job"}
        initial={editing ? toFormValues(editing) : null}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={editing ? updateApp : createApp}
      />

      <ImportUrlModal open={importOpen} onClose={() => setImportOpen(false)} onImported={load} />

      {needsOnboarding && (
        <Onboarding
          initialAddress={homeAddress}
          onDone={(address) => {
            setHomeAddress(address);
            setNeedsOnboarding(false);
          }}
        />
      )}
    </div>
  );
}
