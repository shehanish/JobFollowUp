import { differenceInCalendarDays, addDays } from "date-fns";
import { FOLLOW_UP_DAYS } from "./constants";

export type FollowUpInfo = {
  daysSinceApplied: number;
  daysUntilFollowUp: number;
  needsFollowUp: boolean;
  stillHaveTime: boolean;
  followUpDate: Date;
  label: string;
};

const OPEN_STATUSES = new Set(["APPLIED", "NEED_FOLLOW_UP"]);

export function getFollowUpInfo(
  appliedAt: Date | string,
  status: string,
  lastResponseAt?: Date | string | null
): FollowUpInfo {
  const applied = typeof appliedAt === "string" ? new Date(appliedAt) : appliedAt;
  const daysSinceApplied = differenceInCalendarDays(new Date(), applied);
  const followUpDate = addDays(applied, FOLLOW_UP_DAYS);
  const daysUntilFollowUp = FOLLOW_UP_DAYS - daysSinceApplied;
  const isOpen = OPEN_STATUSES.has(status) && !lastResponseAt;
  const needsFollowUp = isOpen && daysSinceApplied >= FOLLOW_UP_DAYS;
  const stillHaveTime = isOpen && daysSinceApplied < FOLLOW_UP_DAYS;

  let label = "—";
  if (!isOpen) {
    label = "Closed";
  } else if (needsFollowUp) {
    label = "Need follow-up";
  } else {
    label = `Still have time (${daysUntilFollowUp}d left)`;
  }

  return {
    daysSinceApplied,
    daysUntilFollowUp,
    needsFollowUp,
    stillHaveTime,
    followUpDate,
    label,
  };
}

export function resolveDisplayStatus(
  status: string,
  appliedAt: Date | string,
  lastResponseAt?: Date | string | null
): string {
  const info = getFollowUpInfo(appliedAt, status, lastResponseAt);
  if (info.needsFollowUp && status === "APPLIED") {
    return "NEED_FOLLOW_UP";
  }
  return status;
}
