import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as cheerio from "cheerio";

const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 2 * 1024 * 1024;

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase().split("%")[0];
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice("::ffff:".length);
    if (isIP(mapped) === 4) return isPrivateIPv4(mapped);
    // Hex-encoded IPv4-mapped IPv6 (e.g. ::ffff:7f00:1)
    const hexParts = mapped.split(":");
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        return isPrivateIPv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
      }
    }
    return true;
  }
  const firstHextet = parseInt(normalized.split(":")[0] || "0", 16);
  if (Number.isNaN(firstHextet)) return true;
  // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast)
  if ((firstHextet & 0xfe00) === 0xfc00) return true;
  if ((firstHextet & 0xffc0) === 0xfe80) return true;
  if ((firstHextet & 0xff00) === 0xff00) return true;
  if (normalized.startsWith("2001:db8:") || normalized.startsWith("64:ff9b:")) return true;
  return false;
}

function isPrivateIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateIPv4(ip);
  if (version === 6) return isPrivateIPv6(ip);
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https job URLs are supported");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not allowed");
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Private or local addresses are not allowed");
  }

  if (isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error("Private or local IP addresses are not allowed");
    }
    return parsed;
  }

  const records = await lookup(host, { all: true }).catch(() => []);
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error("URL host could not be safely resolved");
  }

  return parsed;
}

async function fetchSafeHtml(startUrl: string): Promise<string> {
  let currentUrl = (await assertSafePublicUrl(startUrl)).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(currentUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Followup/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error(`Redirect without location (${res.status})`);
      if (hop === MAX_REDIRECTS) throw new Error("Too many redirects while fetching job page");
      currentUrl = (await assertSafePublicUrl(new URL(location, currentUrl).toString())).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`Could not fetch job page (${res.status})`);
    }

    const contentType = res.headers.get("content-type") ?? "";
    if (contentType && !/text\/html|application\/xhtml|text\/plain/i.test(contentType)) {
      throw new Error("URL did not return an HTML page");
    }

    const reader = res.body?.getReader();
    if (!reader) return "";
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_HTML_BYTES) {
          await reader.cancel();
          throw new Error("Job page is too large to import");
        }
        chunks.push(value);
      }
    }
    return Buffer.concat(chunks).toString("utf8");
  }

  throw new Error("Too many redirects while fetching job page");
}

export type ScrapedJob = {
  company: string;
  jobTitle: string;
  salary: string | null;
  location: string | null;
  description: string | null;
  jobUrl: string;
};

function clean(text: string | undefined | null): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function pickSalary($: cheerio.CheerioAPI, text: string): string | null {
  const jsonLdSalary = extractJsonLd($).salary;
  if (jsonLdSalary) return jsonLdSalary;

  const patterns = [
    /€\s?\d[\d.,]*\s?[–\-—]\s?€?\s?\d[\d.,]*/i,
    /\$\s?\d[\d.,]*\s?[–\-—]\s?\$?\s?\d[\d.,]*/i,
    /\d[\d.,]*\s?[–\-—]\s?\d[\d.,]*\s?(EUR|USD|€|\$)/i,
    /(salary|compensation|pay)[:\s]+([^\n.]{5,60})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return clean(match[0]);
  }
  return null;
}

function extractJsonLd($: cheerio.CheerioAPI): {
  title?: string;
  company?: string;
  location?: string;
  description?: string;
  salary?: string;
} {
  const result: {
    title?: string;
    company?: string;
    location?: string;
    description?: string;
    salary?: string;
  } = {};

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).html();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        const graph = item["@graph"] ?? [item];
        for (const node of graph) {
          const type = String(node["@type"] ?? "");
          if (!type.toLowerCase().includes("job")) continue;
          result.title = result.title ?? node.title;
          result.company =
            result.company ??
            node.hiringOrganization?.name ??
            node.hiringOrganization;
          result.location =
            result.location ??
            node.jobLocation?.address?.addressLocality ??
            node.jobLocation?.name ??
            (typeof node.jobLocation === "string" ? node.jobLocation : undefined);
          result.description = result.description ?? node.description;
          const base = node.baseSalary?.value ?? node.baseSalary;
          if (base) {
            if (typeof base === "object") {
              const min = base.minValue ?? base.value;
              const max = base.maxValue;
              const currency = node.baseSalary?.currency ?? "EUR";
              result.salary = max
                ? `${currency} ${min} – ${max}`
                : `${currency} ${min}`;
            } else {
              result.salary = String(base);
            }
          }
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  return result;
}

export async function scrapeJobFromUrl(jobUrl: string): Promise<ScrapedJob> {
  const html = await fetchSafeHtml(jobUrl);
  const $ = cheerio.load(html);
  const jsonLd = extractJsonLd($);
  const pageText = $("body").text();

  const ogTitle = clean($('meta[property="og:title"]').attr("content"));
  const titleTag = clean($("title").first().text());
  const h1 = clean($("h1").first().text());

  const jobTitle =
    clean(jsonLd.title) ||
    h1 ||
    ogTitle ||
    titleTag.split(/[|\-–—]/)[0] ||
    "Unknown role";

  let company =
    clean(jsonLd.company) ||
    clean($('[data-company], .company-name, .topcard__org-name-link').first().text()) ||
    clean($('meta[property="og:site_name"]').attr("content")) ||
    "";

  if (!company && ogTitle.includes(" at ")) {
    company = clean(ogTitle.split(" at ").pop());
  }
  if (!company && titleTag.toLowerCase().includes(" at ")) {
    company = clean(titleTag.split(/ at /i).pop()?.split(/[|\-–—]/)[0]);
  }
  if (!company) company = "Unknown company";

  const location =
    clean(jsonLd.location) ||
    clean(
      $('[data-testid="job-location"], .job-search-card__location, .topcard__flavor--bullet')
        .first()
        .text()
    ) ||
    null;

  let description =
    clean(jsonLd.description)?.slice(0, 4000) ||
    clean($('meta[name="description"]').attr("content")) ||
    clean($('meta[property="og:description"]').attr("content")) ||
    null;

  if (description) {
    description = description.replace(/<[^>]+>/g, " ");
  }

  const salary = pickSalary($, pageText);

  return {
    company,
    jobTitle,
    salary,
    location,
    description,
    jobUrl,
  };
}
