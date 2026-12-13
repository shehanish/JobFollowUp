import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { enrichApplication, getUserHomeAddress } from "@/lib/applications";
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

const updateSchema = z.object({
  company: z.string().trim().min(1).max(200).optional(),
  jobTitle: z.string().trim().min(1).max(200).optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  salary: z.string().max(120).nullable().optional(),
  notes: z.string().max(5000).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  companyAddress: z.string().max(300).nullable().optional(),
  appliedAt: isoDateSchema.optional(),
  jobUrl: httpUrlSchema.nullable().optional(),
  description: z.string().max(10000).nullable().optional(),
  lastResponseAt: isoDateSchema.nullable().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const { id } = await params;
  const app = await prisma.jobApplication.findFirst({ where: { id, userId } });
  if (!app) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const events = await prisma.gmailEvent.findMany({
    where: { applicationId: id, userId },
    orderBy: { receivedAt: "asc" },
    select: { id: true, kind: true, receivedAt: true, subject: true, sender: true },
  });
  return NextResponse.json({ ...enrichApplication(app), events });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const { id } = await params;
  const existing = await prisma.jobApplication.findFirst({ where: { id, userId } });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const locationChanged =
    data.location !== undefined || data.companyAddress !== undefined;
  let commuteUpdate: {
    commuteText?: string;
    commuteMinutes?: number | null;
    companyAddress?: string | null;
  } = {};

  if (locationChanged) {
    const homeAddress = await getUserHomeAddress(userId);
    const destination =
      data.companyAddress ?? data.location ?? existing.companyAddress ?? existing.location;
    const commute = await calculateCommute(destination, homeAddress);
    commuteUpdate = {
      commuteText: commute.commuteText,
      commuteMinutes: commute.commuteMinutes,
      companyAddress: data.companyAddress ?? commute.resolvedAddress ?? existing.companyAddress,
    };
  }

  const app = await prisma.jobApplication.update({
    where: { id },
    data: {
      ...data,
      appliedAt: data.appliedAt ? new Date(data.appliedAt) : undefined,
      lastResponseAt:
        data.lastResponseAt === undefined
          ? undefined
          : data.lastResponseAt
            ? new Date(data.lastResponseAt)
            : null,
      ...commuteUpdate,
    },
  });

  return NextResponse.json(enrichApplication(app));
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const { id } = await params;
  const existing = await prisma.jobApplication.findFirst({ where: { id, userId } });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await prisma.jobApplication.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
