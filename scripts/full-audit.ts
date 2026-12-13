import "dotenv/config";
import type { gmail_v1 } from "googleapis";
import { prisma } from "../src/lib/prisma";
import { getGmailClientForUser, SEARCH_QUERY } from "../src/lib/gmail";
import { explainJobMail, htmlToText } from "../src/lib/gmail-parser";

function decode(data: string) {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}
function body(part: gmail_v1.Schema$MessagePart | undefined, out: { plain: string[]; html: string[] }) {
  if (!part) return;
  if (part.body?.data && !part.filename) {
    if (part.mimeType === "text/plain") out.plain.push(decode(part.body.data));
    else if (part.mimeType === "text/html") out.html.push(decode(part.body.data));
  }
  for (const c of part.parts ?? []) body(c, out);
}

async function listIds(gmail: gmail_v1.Gmail, q: string) {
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
  const range = `after:${Math.floor(new Date("2026-11-06").getTime() / 1000)} before:${Math.floor(new Date("2026-12-10").getTime() / 1000)}`;
  const all = await listIds(gmail, `${range} -from:me`);
  const matched = new Set(await listIds(gmail, `${SEARCH_QUERY} ${range}`));
  const events = await prisma.gmailEvent.findMany();
  const owner = (user.name ?? "").split(/\s+/).filter(Boolean);
  if (user.name) owner.push(user.name);

  const changed: string[] = [];
  const found: string[] = [];
  const missedBySearch: string[] = [];
  const getMsg = async (id: string) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await gmail.users.messages.get({ userId: "me", id, format: "full" });
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        if (attempt > 6 || !/quota|rate/i.test(message)) throw e;
        await new Promise((r) => setTimeout(r, 15000));
      }
    }
  };
  for (let i = 0; i < all.length; i += 1) {
    const batch = [await getMsg(all[i])];
    for (const res of batch) {
      const h = res.data.payload?.headers ?? [];
      const get = (n: string) => h.find((x) => x.name?.toLowerCase() === n)?.value ?? "";
      const out = { plain: [] as string[], html: [] as string[] };
      body(res.data.payload, out);
      const plain = out.plain.join("\n").trim();
      const text = plain.length > 80 ? plain : out.html.map(htmlToText).join("\n").trim() || plain;
      const mail = { from: get("from"), subject: get("subject"), body: text || res.data.snippet || "" };
      const { parsed } = explainJobMail(mail, owner);
      const stored = events.find((e) => e.messageId === res.data.id);
      const line = `${new Date(Number(res.data.internalDate)).toISOString().slice(0, 10)} | ${mail.from.slice(0, 45)} | ${mail.subject.slice(0, 80)}`;
      if (stored && stored.kind !== parsed?.kind) changed.push(`${stored.kind} -> ${parsed?.kind ?? "SKIP"} | ${line}`);
      if (!stored && parsed) found.push(`${parsed.kind} ${parsed.company} / ${parsed.jobTitle} | ${line}`);
      if (parsed && !matched.has(res.data.id!)) missedBySearch.push(`${parsed.kind} | ${line}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  console.log("emails:", all.length, "imported:", events.length);
  console.log("\n=== CHANGED vs imported (", changed.length, ")\n" + changed.join("\n"));
  console.log("\n=== NEW job emails (", found.length, ")\n" + found.join("\n"));
  console.log("\n=== parsed as job email but NOT found by Gmail search (", missedBySearch.length, ")\n" + missedBySearch.join("\n"));
}

main().finally(() => prisma.$disconnect());
