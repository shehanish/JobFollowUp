import { NextRequest, NextResponse } from "next/server";
import { calculateCommute } from "@/lib/commute";
import { getUserHomeAddress } from "@/lib/applications";
import { requireUser } from "@/lib/auth-helpers";

export async function GET(req: NextRequest) {
  const authResult = await requireUser();
  if ("error" in authResult) return authResult.error;
  const { userId } = authResult;

  const destination = req.nextUrl.searchParams.get("to");
  if (!destination) {
    return NextResponse.json({ error: "Missing destination" }, { status: 400 });
  }
  const homeAddress = await getUserHomeAddress(userId);
  const result = await calculateCommute(destination, homeAddress);
  return NextResponse.json(result);
}
