import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { syncGmailApplications } from "@/lib/gmail";

const lastSyncByUser = new Map<string, number>();
const MIN_SYNC_INTERVAL_MS = 15_000;

function startOfDay(dateStr: string): Date {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid From date");
  return d;
}

function endOfDay(dateStr: string): Date {
  const d = new Date(`${dateStr}T23:59:59.999`);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid To date");
  return d;
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Connect Gmail first (Sign in with Google)." },
      { status: 401 }
    );
  }

  const last = lastSyncByUser.get(session.user.id) ?? 0;
  if (Date.now() - last < MIN_SYNC_INTERVAL_MS) {
    return NextResponse.json(
      { error: "Please wait a few seconds before syncing again." },
      { status: 429 }
    );
  }

  if (!process.env.AUTH_GOOGLE_ID || !process.env.AUTH_GOOGLE_SECRET) {
    return NextResponse.json(
      {
        error:
          "Google OAuth is not configured. Add AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET to .env",
      },
      { status: 503 }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const from = typeof body.from === "string" ? body.from.trim() : "";
    const to = typeof body.to === "string" ? body.to.trim() : "";

    if (!from || !to) {
      return NextResponse.json(
        { error: "Choose a From and To date. Sync will not search your whole inbox." },
        { status: 400 }
      );
    }

    const after = startOfDay(from);
    const before = endOfDay(to);

    if (after > before) {
      return NextResponse.json(
        { error: "From date must be on or before To date." },
        { status: 400 }
      );
    }

    // Safety cap: refuse huge ranges that would scan years of mail
    const maxRangeDays = 366;
    const rangeDays = (before.getTime() - after.getTime()) / 86400000;
    if (rangeDays > maxRangeDays) {
      return NextResponse.json(
        { error: "Date range can be at most 1 year. Narrow the period and try again." },
        { status: 400 }
      );
    }

    const result = await syncGmailApplications(session.user.id, { after, before });
    lastSyncByUser.set(session.user.id, Date.now());
    return NextResponse.json({ ...result, from, to });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gmail sync failed";
    const status =
      /scope|insufficient|permission/i.test(message) ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
