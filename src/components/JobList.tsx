"use client";

import {
  appliedAgo,
  CompanyLogo,
  followUpHint,
  StatusPill,
  UNKNOWN_ROLE,
  type AppRow,
} from "./ui";

type Props = {
  apps: AppRow[];
  selectedId: string | null;
  onSelect: (app: AppRow) => void;
};

export function JobList({ apps, selectedId, onSelect }: Props) {
  return (
    <div className="job-list">
      {apps.map((app) => {
        const hint = followUpHint(app);
        const unknown = app.jobTitle === UNKNOWN_ROLE;
        return (
          <div
            key={app.id}
            className={`job-row${selectedId === app.id ? " selected" : ""}`}
            onClick={() => onSelect(app)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && onSelect(app)}
          >
            <CompanyLogo name={app.company} />
            <div className="job-main">
              <div className={`job-title${unknown ? " unknown" : ""}`}>
                {unknown ? "Role not specified" : app.jobTitle}
              </div>
              <div className="job-company">
                <span>{app.company}</span>
                <span className="sep" aria-hidden>
                  ·
                </span>
                <span className="when">{appliedAgo(app.followUp.daysSinceApplied)}</span>
              </div>
            </div>
            <div className="job-side">
              <StatusPill status={app.displayStatus} />
              {hint && (
                <span className={`followup-hint${hint.urgent ? " urgent" : ""}`}>{hint.text}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
