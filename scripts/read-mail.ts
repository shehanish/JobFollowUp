import "dotenv/config";
import type { gmail_v1 } from "googleapis";
import { prisma } from "../src/lib/prisma";
import { getGmailClientForUser } from "../src/lib/gmail";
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

async function main() {
  const user = await prisma.user.findFirstOrThrow();
  const gmail = await getGmailClientForUser(user.id);
  for (const q of process.argv.slice(2)) {
    const list = await gmail.users.messages.list({ userId: "me", q, maxResults: 3 });
    for (const m of list.data.messages ?? []) {
      const res = await gmail.users.messages.get({ userId: "me", id: m.id!, format: "full" });
      const h = res.data.payload?.headers ?? [];
      const get = (n: string) => h.find((x) => x.name?.toLowerCase() === n)?.value ?? "";
      const out = { plain: [] as string[], html: [] as string[] };
      body(res.data.payload, out);
      const plain = out.plain.join("\n").trim();
      const text = plain.length > 80 ? plain : out.html.map(htmlToText).join("\n").trim() || plain;
      const mail = { from: get("from"), subject: get("subject"), body: text };
      const ownerNames = (user.name ?? "").split(/\s+/).filter(Boolean);
      if (user.name) ownerNames.push(user.name);
      console.log("=====", mail.from, "|", mail.subject);
      console.log(JSON.stringify(explainJobMail(mail, ownerNames)));
      console.log(text.replace(/\s+/g, " ").slice(0, 1500));
    }
  }
}

main().finally(() => prisma.$disconnect());
