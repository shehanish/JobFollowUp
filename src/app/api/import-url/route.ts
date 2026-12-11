import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { scrapeJobFromUrl } from "@/lib/job-scraper";
import { calculateCommute } from "@/lib/commute";
import { enrichApplication, getUserHomeAddress } from "@/lib/applications";
import { requireUser } from "@/lib/auth-helpers";

const schema = z.object({
  url: z.string().url(),
  save: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid job URL is required" }, { status: 400 });
  }

  try {
    const scraped = await scrapeJobFromUrl(parsed.data.url);
    const homeAddress = await getUserHomeAddress(userId);
    const commute = await calculateCommute(scraped.location, homeAddress);

    if (!parsed.data.save) {
      return NextResponse.json({
        ...scraped,
        commuteText: commute.commuteText,
        commuteMinutes: commute.commuteMinutes,
        companyAddress: commute.resolvedAddress,
      });
    }

    const app = await prisma.jobApplication.create({
      data: {
        userId,
        company: scraped.company,
        jobTitle: scraped.jobTitle,
        salary: scraped.salary,
        location: scraped.location,
        description: scraped.description,
        jobUrl: scraped.jobUrl,
        companyAddress: commute.resolvedAddress,
        commuteText: commute.commuteText,
        commuteMinutes: commute.commuteMinutes,
        status: "APPLIED",
        source: "url",
        appliedAt: new Date(),
      },
    });

    return NextResponse.json(enrichApplication(app), { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to import job";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
