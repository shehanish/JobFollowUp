import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { listApplications, getDashboardStats, enrichApplication, getUserHomeAddress } from "@/lib/applications";
import { calculateCommute } from "@/lib/commute";
import { APPLICATION_STATUSES } from "@/lib/constants";
import { requireUser } from "@/lib/auth-helpers";

const httpUrlSchema = z
  .string()
  .url("Job URL must be a valid URL")
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  }, "Job URL must start with http:// or https://");

const isoDateSchema = z
  .string()
  .refine((value) => !Number.isNaN(new Date(value).getTime()), "Invalid date");

const createSchema = z.object({
  company: z.string().trim().min(1).max(200),
  jobTitle: z.string().trim().min(1).max(200),
  status: z.enum(APPLICATION_STATUSES).optional(),
  salary: z.string().max(120).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  companyAddress: z.string().max(300).nullable().optional(),
  appliedAt: isoDateSchema.optional(),
  jobUrl: httpUrlSchema.nullable().optional(),
  description: z.string().max(10000).nullable().optional(),
  source: z.enum(["manual", "url", "gmail"]).optional(),
});

export async function GET(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const { searchParams } = req.nextUrl;
  if (searchParams.get("stats") === "1") {
    return NextResponse.json(await getDashboardStats(userId));
  }

  const from = searchParams.get("from") ?? undefined;
  const to = searchParams.get("to") ?? undefined;
  if (from && Number.isNaN(new Date(from).getTime())) {
    return NextResponse.json({ error: "Invalid from date" }, { status: 400 });
  }
  if (to && Number.isNaN(new Date(to).getTime())) {
    return NextResponse.json({ error: "Invalid to date" }, { status: 400 });
  }

  const apps = await listApplications(userId, {
    status: searchParams.get("status") ?? undefined,
    from,
    to,
    q: searchParams.get("q") ?? undefined,
    followUp: searchParams.get("followUp") ?? undefined,
  });

  return NextResponse.json(apps);
}

export async function POST(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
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
