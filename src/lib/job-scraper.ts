import * as cheerio from "cheerio";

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
  const res = await fetch(jobUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; JobFollowup/1.0; +https://localhost) AppleWebKit/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error(`Could not fetch job page (${res.status})`);
  }

  const html = await res.text();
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
