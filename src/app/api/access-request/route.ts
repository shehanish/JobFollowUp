import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const requestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(254),
  website: z.string().optional(),
});

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX = 5;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
}

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please enter a valid email address." },
      { status: 400 }
    );
  }

  // Silently ignore bot submissions that fill the hidden honeypot field
  if (parsed.data.website?.trim()) {
    return NextResponse.json({ ok: true });
  }

  if (isRateLimited(clientIp(req))) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      { status: 429 }
    );
  }

  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.ACCESS_REQUEST_TO_EMAIL || "shehani1207@gmail.com";
  const fromEmail = process.env.RESEND_FROM_EMAIL || "Followup <onboarding@resend.dev>";

  if (!apiKey) {
    return NextResponse.json(
      {
        error: `Email service is not configured yet. Please send your email directly to ${toEmail}.`,
      },
      { status: 503 }
    );
  }

  const requestedEmail = parsed.data.email;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: requestedEmail,
        subject: `Followup access request: ${requestedEmail}`,
        text: [
          "New Followup Gmail tracking request:",
          "",
          `Preferred Gmail: ${requestedEmail}`,
          `Requested at: ${new Date().toISOString()}`,
        ].join("\n"),
      }),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Could not send request. Please email ${toEmail} directly.` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: `Could not send request. Please email ${toEmail} directly.` },
      { status: 502 }
    );
  }
}
