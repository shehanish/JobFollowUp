import { google, type gmail_v1 } from "googleapis";
import { prisma } from "./prisma";
import {
  htmlToText,
  parseJobMail,
  sameCompany,
  similarTitle,
  type MailKind,
} from "./gmail-parser";
import type { JobApplication } from "@/generated/prisma/client";

// Gmail OR-group: words are whole-word matches, so include German compounds separately.
export const SEARCH_QUERY = [
  "{",
  // English application / status
  "application applying applied applicant applicants candidacy candidate candidates",
  "\"thank you for applying\" \"thanks for applying\" \"application received\" \"application submitted\"",
  "\"application confirmation\" \"confirmation of your application\" \"we received your application\"",
  "\"your interest\" \"next steps\" \"offer letter\" \"job offer\" \"employment offer\"",
  "interview interviews interviewing assessment assessments recruiter recruiting recruitment",
  "\"hiring team\" \"talent acquisition\" \"under review\" shortlisted shortlisting",
  "rejected rejection unsuccessful \"not selected\" \"not moving forward\"",
  // German application / status
  "bewerbung bewerbungen bewerben beworben bewerber bewerberin bewerbungsunterlagen bewerbungsverfahren",
  "eingangsbestätigung unterlagen interesse ausschreibung stellenausschreibung stellenangebot stellenangebote",
  "vorstellungsgespräch bewerbungsgespräch kennenlerngespräch telefoninterview videointerview",
  "absage zusage zusagen vertragsangebot arbeitsvertrag personalabteilung karriere recruiting recruiter",
  "auswahlverfahren auswahlprozess auswahlrunde lebenslauf anschreiben",
  "position role stelle stellen job vacancy openings assessment assessments",
  // Common ATS / calendar invite sources
  "from:calendly.com from:ashbyhq.com from:greenhouse.io from:lever.co from:smartrecruiters.com",
  "from:personio.de from:personio.com from:join.com from:recruitee.com from:softgarden.io",
  "from:adeccogroup.com from:hays.de from:randstad.de from:michaelpage.de from:roberthalf.com",
  "}",
  "-from:me -category:social -in:chats",
].join(" ");

const MAX_MESSAGES = 500;
const FETCH_CONCURRENCY = 8;
const UNKNOWN_ROLE = "Unknown role";
const UNKNOWN_COMPANY = "Unknown company";
const OPEN_STATUSES = new Set(["APPLIED", "NEED_FOLLOW_UP", "INTERVIEW"]);

type Gmail = gmail_v1.Gmail;

function getOAuthClient() {
  const baseUrl =
    process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return new google.auth.OAuth2(
    process.env.AUTH_GOOGLE_ID,
    process.env.AUTH_GOOGLE_SECRET,
    `${baseUrl.replace(/\/$/, "")}/api/auth/callback/google`
  );
}

export async function getGmailClientForUser(userId: string) {
  const account = await prisma.account.findFirst({
    where: { userId, provider: "google" },
  });

  if (!account?.access_token) {
    throw new Error("Gmail is not connected. Sign in with Google first.");
  }

  const scope = account.scope ?? "";
  if (!scope.includes("gmail.readonly") && !scope.includes("gmail.modify")) {
    throw new Error(
      "Gmail permission is missing. Click Disconnect, then Connect Gmail again and allow Gmail access when Google asks."
    );
  }

  const auth = getOAuthClient();
  auth.setCredentials({
    access_token: account.access_token,
    refresh_token: account.refresh_token,
    expiry_date: account.expires_at ? account.expires_at * 1000 : undefined,
    scope: account.scope ?? undefined,
  });

  auth.on("tokens", (tokens) => {
    void prisma.account
      .update({
        where: { id: account.id },
        data: {
          access_token: tokens.access_token ?? account.access_token,
          expires_at: tokens.expiry_date
            ? Math.floor(tokens.expiry_date / 1000)
            : account.expires_at,
          refresh_token: tokens.refresh_token ?? account.refresh_token,
          scope: tokens.scope ?? account.scope,
        },
      })
      .catch(() => {
        // Avoid unhandled rejections if token refresh write fails
      });
  });

  return google.gmail({ version: "v1", auth });
}

// ---------- Gmail fetching ----------

function headerValue(headers: gmail_v1.Schema$MessagePartHeader[] | undefined, name: string) {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? "";
}

function decodeBase64Url(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function collectBodies(
  part: gmail_v1.Schema$MessagePart | undefined,
  out: { plain: string[]; html: string[] }
) {
  if (!part) return;
  const mime = part.mimeType ?? "";
  if (part.body?.data && !part.filename) {
    if (mime === "text/plain") out.plain.push(decodeBase64Url(part.body.data));
    else if (mime === "text/html") out.html.push(decodeBase64Url(part.body.data));
  }
  for (const child of part.parts ?? []) collectBodies(child, out);
}

function messageBody(payload: gmail_v1.Schema$MessagePart | undefined): string {
  const out = { plain: [] as string[], html: [] as string[] };
  collectBodies(payload, out);
  const plain = out.plain.join("\n").trim();
  if (plain.length > 80) return plain;
  const html = out.html.map(htmlToText).join("\n").trim();
  return html || plain;
}

async function listMessageIds(gmail: Gmail, after: Date, before: Date): Promise<string[]> {
  // Gmail after:/before: take unix seconds; before is exclusive
  const afterSec = Math.floor(after.getTime() / 1000);
  const beforeSec = Math.floor(before.getTime() / 1000) + 1;
  const q = `${SEARCH_QUERY} after:${afterSec} before:${beforeSec}`;

  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await withRetry(() =>
      gmail.users.messages.list({ userId: "me", q, maxResults: 100, pageToken })
    );
    for (const m of res.data.messages ?? []) if (m.id) ids.push(m.id);
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken && ids.length < MAX_MESSAGES);

  return ids.slice(0, MAX_MESSAGES);
}

type FetchedMail = {
  id: string;
  from: string;
  subject: string;
  body: string;
  receivedAt: Date;
};

function formatGmailAuthError(error: unknown): Error | null {
  const e = error as {
    code?: number;
    status?: number;
    message?: string;
    response?: { data?: { error?: string; error_description?: string } };
  };
  const parts = [
    e?.message ?? "",
    e?.response?.data?.error ?? "",
    e?.response?.data?.error_description ?? "",
  ].join(" ");

  if (/invalid_grant|invalid_token|token has been expired or revoked|invalid credentials/i.test(parts) || e?.code === 401 || e?.status === 401) {
    return new Error("Gmail connection expired. Click Reconnect below, then sync again.");
  }
  if (/insufficient|scope/i.test(parts)) {
    return new Error("Gmail permission is missing. Click Reconnect below and allow Gmail access.");
  }
  return null;
}

function isRateLimited(error: unknown) {
  const e = error as { code?: number; status?: number; message?: string };
  const code = e?.code ?? e?.status;
  return code === 429 || (code === 403 && /quota|rate ?limit/i.test(e?.message ?? ""));
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (!isRateLimited(error) || attempt >= 5) throw error;
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
    }
  }
}

async function fetchMessage(gmail: Gmail, id: string): Promise<FetchedMail> {
  const res = await withRetry(() => gmail.users.messages.get({ userId: "me", id, format: "full" }));
  const headers = res.data.payload?.headers;
  const internal = Number(res.data.internalDate);
  return {
    id,
    from: headerValue(headers, "From"),
    subject: headerValue(headers, "Subject"),
    body: messageBody(res.data.payload) || res.data.snippet || "",
    receivedAt: Number.isFinite(internal) ? new Date(internal) : new Date(headerValue(headers, "Date")),
  };
}

async function fetchAll(gmail: Gmail, ids: string[]): Promise<FetchedMail[]> {
  const results: FetchedMail[] = [];
  for (let i = 0; i < ids.length; i += FETCH_CONCURRENCY) {
    const batch = ids.slice(i, i + FETCH_CONCURRENCY);
    results.push(...(await Promise.all(batch.map((id) => fetchMessage(gmail, id)))));
  }
  return results;
}

// ---------- matching ----------

function isUnknownTitle(title: string | null | undefined) {
  return !title || title === UNKNOWN_ROLE;
}

function findApplication(
  apps: JobApplication[],
  subjectsByApp: Map<string, string[]>,
  company: string | null,
  title: string | null,
  kind: MailKind,
  receivedAt: Date
): JobApplication | null {
  if (!company) return null;
  const byRecent = (a: JobApplication, b: JobApplication) => b.appliedAt.getTime() - a.appliedAt.getTime();
  let sameCo = apps.filter((a) => sameCompany(a.company, company)).sort(byRecent);

  // A brand or programme name (e.g. STACKIT under Schwarz Digits) may only appear in a job title or earlier email subject
  if (!sameCo.length && company.length >= 4) {
    const word = new RegExp(`\\b${company.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    sameCo = apps
      .filter(
        (a) =>
          word.test(a.jobTitle) ||
          word.test(a.company) ||
          (subjectsByApp.get(a.id) ?? []).some((s) => word.test(s))
      )
      .sort(byRecent);
  }
  if (!sameCo.length) return null;

  if (title) {
    const byTitle = sameCo.find((a) => !isUnknownTitle(a.jobTitle) && similarTitle(a.jobTitle, title));
    if (byTitle) return byTitle;
  }

  if (kind === "APPLIED") {
    if (!title) return sameCo[0];
    return sameCo.find((a) => isUnknownTitle(a.jobTitle)) ?? null;
  }

  const openBefore = sameCo.filter(
    (a) => OPEN_STATUSES.has(a.status) && a.appliedAt.getTime() <= receivedAt.getTime()
  );
  if (title) {
    const untitled = openBefore.find((a) => isUnknownTitle(a.jobTitle));
    if (untitled) return untitled;
  }
  return openBefore[0] ?? sameCo[0];
}

// ---------- sync ----------

export type GmailSyncResult = {
  emailsRead: number;
  jobEmails: number;
  applications: number;
  rejections: number;
  interviews: number;
  offers: number;
  created: number;
  updated: number;
  alreadySynced: number;
};

export async function syncGmailApplications(
  userId: string,
  options: { after: Date; before: Date }
): Promise<GmailSyncResult> {
  if (!options.after || !options.before) {
    throw new Error("A From and To date are required for Gmail sync.");
  }

  const gmail = await getGmailClientForUser(userId);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const ownerNames = (user?.name ?? "").split(/\s+/).filter(Boolean);
  if (user?.name) ownerNames.push(user.name);

  let ids: string[];
  try {
    ids = await listMessageIds(gmail, options.after, options.before);
  } catch (error) {
    throw formatGmailAuthError(error) ?? error;
  }

  const known = await prisma.gmailEvent.findMany({
    where: { userId, messageId: { in: ids } },
    select: { messageId: true },
  });
  const knownIds = new Set(known.map((k) => k.messageId));
  const toFetch = ids.filter((id) => !knownIds.has(id));

  let fetched: FetchedMail[];
  try {
    fetched = await fetchAll(gmail, toFetch);
  } catch (error) {
    throw formatGmailAuthError(error) ?? error;
  }

  const mails = fetched
    .filter((m) => m.receivedAt >= options.after && m.receivedAt <= options.before)
    .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());

  const apps = await prisma.jobApplication.findMany({ where: { userId } });
  const subjectsByApp = new Map<string, string[]>();
  for (const ev of await prisma.gmailEvent.findMany({
    where: { userId },
    select: { applicationId: true, subject: true },
  })) {
    if (!ev.applicationId) continue;
    subjectsByApp.set(ev.applicationId, [...(subjectsByApp.get(ev.applicationId) ?? []), ev.subject]);
  }
  const result: GmailSyncResult = {
    emailsRead: mails.length,
    jobEmails: 0,
    applications: 0,
    rejections: 0,
    interviews: 0,
    offers: 0,
    created: 0,
    updated: 0,
    alreadySynced: knownIds.size,
  };

  for (const mail of mails) {
    const parsed = parseJobMail(mail, ownerNames);
    if (!parsed) continue;

    result.jobEmails += 1;
    if (parsed.kind === "APPLIED") result.applications += 1;
    if (parsed.kind === "REJECTED") result.rejections += 1;
    if (parsed.kind === "INTERVIEW") result.interviews += 1;
    if (parsed.kind === "OFFER") result.offers += 1;

    const existing = findApplication(
      apps,
      subjectsByApp,
      parsed.company,
      parsed.jobTitle,
      parsed.kind,
      mail.receivedAt
    );
    let applicationId: string;

    if (!existing) {
      const created = await prisma.jobApplication.create({
        data: {
          userId,
          company: parsed.company ?? UNKNOWN_COMPANY,
          jobTitle: parsed.jobTitle ?? UNKNOWN_ROLE,
          status: parsed.kind,
          appliedAt: mail.receivedAt,
          lastResponseAt: parsed.kind === "APPLIED" ? null : mail.receivedAt,
          notes:
            parsed.kind === "APPLIED"
              ? null
              : "Applied date unknown — the first email found was a response, not a confirmation.",
          source: "gmail",
        },
      });
      apps.push(created);
      applicationId = created.id;
      result.created += 1;
    } else {
      const data: Partial<JobApplication> = {};

      if (isUnknownTitle(existing.jobTitle) && parsed.jobTitle) data.jobTitle = parsed.jobTitle;
      if (existing.company === UNKNOWN_COMPANY && parsed.company) data.company = parsed.company;

      if (parsed.kind === "APPLIED") {
        if (mail.receivedAt < existing.appliedAt) data.appliedAt = mail.receivedAt;
      } else {
        const lastChange = existing.lastResponseAt ?? existing.appliedAt;
        if (mail.receivedAt >= lastChange) {
          data.status = parsed.kind;
          data.lastResponseAt = mail.receivedAt;
        }
      }

      if (Object.keys(data).length) {
        const updated = await prisma.jobApplication.update({ where: { id: existing.id }, data });
        apps.splice(apps.indexOf(existing), 1, updated);
        result.updated += 1;
      }
      applicationId = existing.id;
    }

    subjectsByApp.set(applicationId, [...(subjectsByApp.get(applicationId) ?? []), mail.subject]);

    await prisma.gmailEvent.create({
      data: {
        userId,
        messageId: mail.id,
        applicationId,
        kind: parsed.kind,
        receivedAt: mail.receivedAt,
        subject: mail.subject.slice(0, 300),
        sender: mail.from.slice(0, 200),
      },
    });
  }

  return result;
}
