import "dotenv/config";
import { writeFileSync } from "node:fs";
import { prisma } from "../src/lib/prisma";
import { getGmailClientForUser, SEARCH_QUERY } from "../src/lib/gmail";

const after = Math.floor(new Date("2026-11-06").getTime() / 1000);
const before = Math.floor(new Date("2026-12-10").getTime() / 1000);

async function listIds(gmail: Awaited<ReturnType<typeof getGmailClientForUser>>, q: string) {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await gmail.users.messages.list({ userId: "me", q, maxResults: 500, pageToken });
    for (const m of res.data.messages ?? []) ids.push(m.id!);
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return ids;
}

async function main() {
  const user = await prisma.user.findFirstOrThrow();
  const gmail = await getGmailClientForUser(user.id);

  const all = await listIds(gmail, `after:${after} before:${before} -from:me`);
  const matched = new Set(await listIds(gmail, `${SEARCH_QUERY} after:${after} before:${before}`));
  const imported = new Set((await prisma.gmailEvent.findMany({ select: { messageId: true } })).map((e) => e.messageId));
  console.log("all:", all.length, "matched by search:", matched.size, "imported:", imported.size);

  const rows: string[] = [];
  for (let i = 0; i < all.length; i += 5) {
    const batch = await Promise.all(
      all.slice(i, i + 5).map((id) =>
        gmail.users.messages.get({ userId: "me", id, format: "metadata", metadataHeaders: ["From", "Subject"] })
      )
    );
    for (const res of batch) {
      const h = res.data.payload?.headers ?? [];
      const get = (n: string) => h.find((x) => x.name?.toLowerCase() === n)?.value ?? "";
      const id = res.data.id!;
      const flag = imported.has(id) ? "IMP" : matched.has(id) ? "SKIP" : "----";
      const labels = (res.data.labelIds ?? []).filter((l) => l.startsWith("CATEGORY_")).join(",");
      rows.push(
        `${flag} | ${new Date(Number(res.data.internalDate)).toISOString().slice(0, 10)} | ${labels} | ${get("from").slice(0, 60)} | ${get("subject").slice(0, 110)} | ${(res.data.snippet ?? "").slice(0, 140)}`
      );
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  writeFileSync("/tmp/inbox-audit.txt", rows.join("\n"));
  console.log("written", rows.length);
}

main().finally(() => prisma.$disconnect());
