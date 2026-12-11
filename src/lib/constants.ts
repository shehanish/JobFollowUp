export const HOME_ADDRESS =
  process.env.HOME_ADDRESS ?? "Dolgenseestraße 13, 10319 Berlin, Germany";

export const FOLLOW_UP_DAYS = 21;

export const APPLICATION_STATUSES = [
  "APPLIED",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
  "NEED_FOLLOW_UP",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  APPLIED: "Applied",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  NEED_FOLLOW_UP: "Need follow-up",
};

export const STATUS_COLORS: Record<ApplicationStatus, string> = {
  APPLIED: "status-applied",
  INTERVIEW: "status-interview",
  OFFER: "status-offer",
  REJECTED: "status-rejected",
  WITHDRAWN: "status-withdrawn",
  NEED_FOLLOW_UP: "status-followup",
};
