import { prisma } from "./prisma";
import { getFollowUpInfo, resolveDisplayStatus } from "./follow-up";
import type { JobApplication } from "@/generated/prisma/client";

export type ApplicationWithMeta = JobApplication & {
  displayStatus: string;
  followUp: ReturnType<typeof getFollowUpInfo>;
};

export function enrichApplication(app: JobApplication): ApplicationWithMeta {
  const displayStatus = resolveDisplayStatus(
    app.status,
    app.appliedAt,
    app.lastResponseAt
  );
  return {
    ...app,
    displayStatus,
    followUp: getFollowUpInfo(app.appliedAt, app.status, app.lastResponseAt),
  };
}

export async function listApplications(
  userId: string,
  params: {
    status?: string;
    from?: string;
    to?: string;
    q?: string;
    followUp?: string;
  } = {}
) {
  const where: Record<string, unknown> = { userId };

  if (params.from || params.to) {
    where.appliedAt = {
      ...(params.from ? { gte: new Date(params.from) } : {}),
      ...(params.to ? { lte: new Date(params.to) } : {}),
    };
  }

  if (params.q) {
    where.OR = [
      { company: { contains: params.q, mode: "insensitive" } },
      { jobTitle: { contains: params.q, mode: "insensitive" } },
      { location: { contains: params.q, mode: "insensitive" } },
      { notes: { contains: params.q, mode: "insensitive" } },
    ];
  }

  if (params.status && params.status !== "ALL" && params.status !== "FOLLOW_UP") {
    where.status = params.status;
  }

  const apps = await prisma.jobApplication.findMany({
    where,
    orderBy: { appliedAt: "desc" },
  });

  let enriched = apps.map(enrichApplication);

  const staleIds: string[] = [];
  for (const app of enriched) {
    if (app.displayStatus === "NEED_FOLLOW_UP" && app.status === "APPLIED") {
      staleIds.push(app.id);
      app.status = "NEED_FOLLOW_UP";
    }
  }
  if (staleIds.length) {
    await prisma.jobApplication.updateMany({
      where: { id: { in: staleIds }, userId },
      data: { status: "NEED_FOLLOW_UP" },
    });
  }

  if (params.status === "FOLLOW_UP" || params.followUp === "needed") {
    enriched = enriched.filter((a) => a.followUp.needsFollowUp);
  } else if (params.followUp === "waiting") {
    enriched = enriched.filter((a) => a.followUp.stillHaveTime);
  }

  if (params.status === "NEED_FOLLOW_UP") {
    enriched = enriched.filter((a) => a.displayStatus === "NEED_FOLLOW_UP");
  }

  return enriched;
}

export async function getDashboardStats(userId: string) {
  const apps = (await prisma.jobApplication.findMany({ where: { userId } })).map(enrichApplication);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  return {
    total: apps.length,
    applied: apps.filter((a) => ["APPLIED", "NEED_FOLLOW_UP"].includes(a.displayStatus)).length,
    interviews: apps.filter((a) => a.displayStatus === "INTERVIEW").length,
    offers: apps.filter((a) => a.displayStatus === "OFFER").length,
    rejected: apps.filter((a) => a.displayStatus === "REJECTED").length,
    needFollowUp: apps.filter((a) => a.followUp.needsFollowUp).length,
    stillHaveTime: apps.filter((a) => a.followUp.stillHaveTime).length,
    thisMonth: apps.filter((a) => a.appliedAt >= monthStart).length,
    rejectedThisMonth: apps.filter(
      (a) => a.displayStatus === "REJECTED" && a.appliedAt >= monthStart
    ).length,
  };
}

export async function getUserHomeAddress(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { homeAddress: true },
  });
  return user?.homeAddress ?? null;
}
