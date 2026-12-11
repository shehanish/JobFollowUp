import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { listApplications, getDashboardStats, enrichApplication, getUserHomeAddress } from "@/lib/applications";
import { calculateCommute } from "@/lib/commute";
import { APPLICATION_STATUSES } from "@/lib/constants";
import { requireUser } from "@/lib/auth-helpers";

const createSchema = z.object({
  company: z.string().min(1),
  jobTitle: z.string().min(1),
  status: z.enum(APPLICATION_STATUSES).optional(),
  salary: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  companyAddress: z.string().nullable().optional(),
  appliedAt: z.string().optional(),
  jobUrl: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  source: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const { searchParams } = req.nextUrl;
  if (searchParams.get("stats") === "1") {
    return NextResponse.json(await getDashboardStats(userId));
  }

  const apps = await listApplications(userId, {
    status: searchParams.get("status") ?? undefined,
    from: searchParams.get("from") ?? undefined,
    to: searchParams.get("to") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    followUp: searchParams.get("followUp") ?? undefined,
  });

  return NextResponse.json(apps);
}

export async function POST(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const homeAddress = await getUserHomeAddress(userId);
  const destination = data.companyAddress || data.location;
  const commute = await calculateCommute(destination, homeAddress);

  const app = await prisma.jobApplication.create({
    data: {
      userId,
      company: data.company,
      jobTitle: data.jobTitle,
      status: data.status ?? "APPLIED",
      salary: data.salary ?? null,
      notes: data.notes ?? null,
      location: data.location ?? null,
      companyAddress: data.companyAddress ?? commute.resolvedAddress,
      commuteText: commute.commuteText,
      commuteMinutes: commute.commuteMinutes,
      appliedAt: data.appliedAt ? new Date(data.appliedAt) : new Date(),
      jobUrl: data.jobUrl ?? null,
      description: data.description ?? null,
      source: data.source ?? "manual",
    },
  });

  return NextResponse.json(enrichApplication(app), { status: 201 });
}
