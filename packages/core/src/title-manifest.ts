import { fetchPages } from "./crawler.js";
import { isHtmlContentType } from "./html.js";

export interface TitleManifest {
  siteUrl: string;
  pages: Array<{ url: string; expectedTitle: string }>;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("title manifest and its page entries must be objects");
  }
  return value as Record<string, unknown>;
}

function targetUrl(value: unknown, base?: URL): URL {
  if (typeof value !== "string" || !value.trim()) throw new Error("title manifest URLs must be non-empty strings");
  const url = new URL(value, base);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new Error("title manifest URLs must be HTTP(S) without credentials or fragments");
  }
  if (base && url.origin !== base.origin) throw new Error("all title manifest URLs must share the site origin");
  return url;
}

function normalizeTitle(title: string): string {
  return title.normalize("NFC").trim().replace(/\s+/gu, " ");
}

export function parseTitleManifest(value: unknown): TitleManifest {
  const { siteUrl, pages } = object(value);
  const site = targetUrl(siteUrl);
  if (!Array.isArray(pages) || !pages.length) throw new Error("title manifest must contain at least one page");
  const origin = new URL(site.origin);
  const seen = new Set<string>();
  const entries = pages.map((entry: unknown) => {
    const row = object(entry);
    const url = targetUrl(row.url, origin).href;
    if (seen.has(url)) throw new Error(`duplicate title manifest URL: ${url}`);
    seen.add(url);
    if (typeof row.expectedTitle !== "string" || !normalizeTitle(row.expectedTitle)) {
      throw new Error(`expectedTitle must be a non-empty string for ${url}`);
    }
    return { url, expectedTitle: normalizeTitle(row.expectedTitle) };
  });
  return { siteUrl: site.href, pages: entries };
}

export async function verifyTitleManifest(input: unknown, options: Parameters<typeof fetchPages>[1] = {}) {
  const manifest = parseTitleManifest(input);
  const { pages } = await fetchPages(manifest.pages.map(page => page.url), {
    ...options,
    includeQuery: true,
    trailingSlash: "preserve",
  });
  const byUrl = new Map(pages.map(page => [page.url, page]));
  const mismatches: Array<{
    url: string;
    expectedTitle: string;
    actualTitle: string | null;
    reason: "missing-title" | "multiple-titles" | "title-mismatch";
  }> = [];
  const unverified: Array<{ url: string; reason: string; status: number | null; finalUrl: string | null }> = [];
  for (const entry of manifest.pages) {
    const page = byUrl.get(entry.url);
    const reason = !page ? "not-fetched"
      : page.blockedByRobots ? "robots-blocked"
      : page.redirectChain.length ? "redirected"
      : page.error || page.status !== 200 ? "http-or-network-error"
      : !isHtmlContentType(page.contentType) ? "not-html"
      : null;
    if (reason) {
      unverified.push({ url: entry.url, reason, status: page?.status ?? null, finalUrl: page?.finalUrl ?? null });
      continue;
    }
    const actualTitle = page?.title ?? null;
    const title = normalizeTitle(actualTitle ?? "");
    if ((page?.titleCount ?? 0) > 1) mismatches.push({ ...entry, actualTitle, reason: "multiple-titles" });
    else if (!title) mismatches.push({ ...entry, actualTitle, reason: "missing-title" });
    else if (title !== entry.expectedTitle) mismatches.push({ ...entry, actualTitle, reason: "title-mismatch" });
  }
  const checked = manifest.pages.length - unverified.length;
  return { total: manifest.pages.length, checked, complete: unverified.length === 0, matching: checked - mismatches.length, mismatches, unverified };
}
