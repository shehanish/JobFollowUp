import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth-helpers";

const patchSchema = z.object({
  homeAddress: z.string().min(3).max(300).nullable().optional(),
  timezone: z.string().min(1).max(80).nullable().optional(),
  onboarded: z.boolean().optional(),
});

export async function GET() {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      homeAddress: true,
      timezone: true,
      onboardedAt: true,
      accounts: {
        where: { provider: "google" },
        select: { scope: true, providerAccountId: true },
        take: 1,
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const google = user.accounts[0];
  const hasGmail =
    Boolean(google?.scope?.includes("gmail.readonly")) ||
    Boolean(google?.scope?.includes("gmail.modify"));

  return NextResponse.json({
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    homeAddress: user.homeAddress,
    timezone: user.timezone,
    onboarded: Boolean(user.onboardedAt),
    gmailConnected: Boolean(google) && hasGmail,
  });
}

export async function PATCH(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      homeAddress: data.homeAddress === undefined ? undefined : data.homeAddress,
      timezone: data.timezone === undefined ? undefined : data.timezone,
      onboardedAt: data.onboarded ? new Date() : undefined,
    },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      homeAddress: true,
      timezone: true,
      onboardedAt: true,
    },
  });

  return NextResponse.json({
    ...user,
    onboarded: Boolean(user.onboardedAt),
  });
}

export async function DELETE() {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  await prisma.user.delete({ where: { id: userId } });
  return NextResponse.json({ ok: true });
}
