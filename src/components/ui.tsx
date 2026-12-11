export type AppRow = {
  id: string;
  company: string;
  jobTitle: string;
  status: string;
  displayStatus: string;
  salary: string | null;
  notes: string | null;
  location: string | null;
  companyAddress: string | null;
  commuteText: string | null;
  commuteMinutes: number | null;
  appliedAt: string;
  lastResponseAt: string | null;
  jobUrl: string | null;
  description: string | null;
  source: string;
  followUp: {
    label: string;
    needsFollowUp: boolean;
    stillHaveTime: boolean;
    daysUntilFollowUp: number;
    daysSinceApplied: number;
  };
};

export type GmailEventRow = {
  id: string;
  kind: string;
  receivedAt: string;
  subject: string;
  sender: string;
};

export const UNKNOWN_ROLE = "Unknown role";

const STATUS_VIEW: Record<string, { label: string; className: string; color: string }> = {
  APPLIED: { label: "Applied", className: "pill-applied", color: "#9b6bf2" },
  NEED_FOLLOW_UP: { label: "Follow up", className: "pill-followup", color: "#f0a020" },
  INTERVIEW: { label: "Interviewing", className: "pill-interview", color: "#2f8be6" },
  OFFER: { label: "Offer", className: "pill-offer", color: "#12b07a" },
  REJECTED: { label: "Not selected", className: "pill-rejected", color: "#e5576f" },
  WITHDRAWN: { label: "Withdrawn", className: "pill-withdrawn", color: "#b8bccb" },
};

export function statusView(status: string) {
  return STATUS_VIEW[status] ?? STATUS_VIEW.APPLIED;
}

export function StatusPill({ status }: { status: string }) {
  const view = statusView(status);
  return <span className={`pill ${view.className}`}>{view.label}</span>;
}

const LOGO_COLORS: Array<[string, string]> = [
  ["#efeefe", "#5b54e8"],
  ["#e3f7ee", "#0f8a5f"],
  ["#fff0e0", "#c25e00"],
  ["#ffe8ec", "#c93a55"],
  ["#e5f4ff", "#1f6fc0"],
  ["#f3edff", "#7c4dde"],
  ["#e6f8f8", "#0f8584"],
  ["#fdeefb", "#b2399d"],
  ["#f1f5e4", "#5b7a12"],
  ["#eef0f6", "#4b5470"],
];

function initials(name: string) {
  const words = name
    .replace(/\b(gmbh|ag|se|inc|ltd|llc|group)\b/gi, "")
    .split(/[\s\-_/&+]+/)
    .filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function CompanyLogo({ name, large }: { name: string; large?: boolean }) {
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [background, color] = LOGO_COLORS[hash % LOGO_COLORS.length];
  return (
    <div className={`logo${large ? " logo-lg" : ""}`} style={{ background, color }} aria-hidden>
      {initials(name)}
    </div>
  );
}

export function appliedAgo(days: number) {
  if (days <= 0) return "Applied today";
  if (days === 1) return "Applied yesterday";
  if (days < 7) return `Applied ${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (days < 30) return `Applied ${weeks} week${weeks > 1 ? "s" : ""} ago`;
  const months = Math.floor(days / 30);
  return `Applied ${months} month${months > 1 ? "s" : ""} ago`;
}

export function followUpHint(app: AppRow): { text: string; urgent: boolean } | null {
  if (app.followUp.needsFollowUp) return { text: "Follow up now", urgent: true };
  if (app.followUp.stillHaveTime) {
    const d = app.followUp.daysUntilFollowUp;
    return { text: `Follow up in ${d} day${d === 1 ? "" : "s"}`, urgent: false };
  }
  return null;
}

export function sourceLabel(source: string) {
  if (source.includes("gmail")) return "via Gmail";
  if (source === "url") return "via job link";
  return "added manually";
}

export function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
