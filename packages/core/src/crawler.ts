import { createHash } from "node:crypto";
import { createBaseline } from "./baseline.js";
import { fetchWithRetry, readResponseBody, RequestFailure } from "./fetcher.js";
import { extractSeoData, isHtmlContentType } from "./html.js";
import { NOOP_LOGGER } from "./logger.js";
import { createPerOriginRequestGate } from "./request-gate.js";
import { fetchRobots, isAllowedByRobots, type RobotsData } from "./robots.js";
import { loadSitemapUrls } from "./sitemap.js";
import type { PageRenderResult, PageSnapshot, ReportBranding, ScanEvent, ScanOptions, ScanResult, Severity, SitemapState, Suppression } from "./types.js";
import { isCrawlableUrl, isSameOrigin, normalizeUrl } from "./urls.js";
import { DEFAULT_USER_AGENT } from "./version.js";

interface CrawlerOptions extends ScanOptions {
  maxPages?: number;
  concurrency?: number;
  timeout?: number;
  includeQuery?: boolean;
  trailingSlash?: "preserve" | "strip";
  respectRobots?: boolean;
  sitemap?: string | null;
  sitemapData?: SitemapState | null;
  userAgent?: string;
  requestDelay?: number;
  delay?: number;
  requestGate?: (url: string) => Promise<void>;
  maxRedirects?: number;
  maxResponseBytes?: number;
  retries?: number;
  robots?: RobotsData;
  sitemapMaxUrls?: number;
  enabledRules?: string[] | null;
  structuredData?: import("./types.js").ScanConfigV1["structuredData"];
  languages?: import("./types.js").ScanConfigV1["languages"];
  severityOverrides?: Record<string, Severity>;
  suppressions?: Suppression[];
  regressionBudgets?: Record<string, number>;
  report?: ReportBranding;
}

interface InternalOptions extends CrawlerOptions {
  maxPages: number;
  concurrency: number;
  timeout: number;
  includeQuery: boolean;
  trailingSlash: "preserve" | "strip";
  respectRobots: boolean;
  sitemap: string | null;
  sitemapData: SitemapState | null;
  userAgent: string;
  requestDelay: number;
  requestGate: (url: string) => Promise<void>;
  maxRedirects: number;
  maxResponseBytes: number;
  retries: number;
  fetch: typeof globalThis.fetch;
  logger: Pick<Console, "debug" | "info" | "warn" | "error">;
}

function emptyPage(url: string, depth: number): PageSnapshot {
  return {
    url,
    finalUrl: null,
    status: null,
    contentType: null,
    blockedByRobots: false,
    error: null,
    title: null,
    description: null,
    canonical: null,
    canonicalRaw: null,
    robots: null,
    xRobotsTag: null,
    lang: null,
    h1Count: 0,
    openGraph: { title: null, description: null, image: null },
    twitter: { card: null, title: null, description: null, image: null },
    hreflang: [],
    jsonLd: [],
    images: [],
    links: [],
    internalLinks: [],
    externalLinks: [],
    wordCount: 0,
    contentHash: null,
    depth,
    redirectChain: [],
    responseBytes: 0,
  };
}

async function emit(options: InternalOptions, event: ScanEvent): Promise<void> {
  await options.onEvent?.(event);
}

async function fetchPage(
  requestUrl: string,
  depth: number,
  siteOrigin: string,
  options: InternalOptions,
  robots: RobotsData,
): Promise<PageSnapshot> {
  const page = emptyPage(requestUrl, depth);
  if (options.respectRobots && !isAllowedByRobots(requestUrl, robots)) {
    page.blockedByRobots = true;
    return page;
  }

  try {
    if (options.renderer) {
      options.signal?.throwIfAborted();
      await options.requestGate(requestUrl);
      const rendered = await options.renderer.render({
        url: requestUrl,
        timeout: options.timeout,
        maxResponseBytes: options.maxResponseBytes,
        userAgent: options.userAgent,
        ...(options.signal ? { signal: options.signal } : {}),
      });
      return populateRenderedPage(page, rendered, requestUrl, siteOrigin, options.includeQuery, options.trailingSlash);
    }
    const { response, redirectChain } = await fetchWithRetry(requestUrl, {
      headers: {
        accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        "user-agent": options.userAgent,
      },
    }, {
      ...options,
      gate: options.requestGate,
      onEvent: options.onEvent,
    });
    const contentType = response.headers.get("content-type") ?? "";
    const isHtml = isHtmlContentType(contentType);
    const finalUrl = normalizeUrl(response.url, undefined, { includeQuery: true });
    page.finalUrl = finalUrl;
    page.status = response.status;
    page.contentType = contentType || null;
    page.xRobotsTag = response.headers.get("x-robots-tag");
    page.redirectChain = redirectChain;

    if (!isHtml) {
      await response.body?.cancel();
      return page;
    }

    const { text: body, bytes } = await readResponseBody(response, options.maxResponseBytes);
    const seo = extractSeoData(body);
    const baseUrl = documentBase(seo.baseHref, response.url || requestUrl);
    const canonical = seo.canonical
      ? normalizeUrl(seo.canonical, baseUrl, { includeQuery: true })
      : null;
    const links = [...new Set(
      seo.links
        .map((link) => normalizeUrl(link, baseUrl, { includeQuery: options.includeQuery, trailingSlash: options.trailingSlash }))
        .filter((link): link is string => Boolean(link)),
    )].sort();
    const hreflang = seo.hreflang.map((item) => ({
      lang: item.lang,
      url: normalizeUrl(item.url, baseUrl, { includeQuery: true }),
    }));
    Object.assign(page, {
      ...seo,
      visibleText: undefined,
      baseHref: undefined,
      canonical,
      canonicalRaw: seo.canonical,
      links,
      internalLinks: links.filter((link) => isSameOrigin(link, siteOrigin)),
      externalLinks: links.filter((link) => !isSameOrigin(link, siteOrigin)),
      hreflang,
      contentHash: seo.visibleText
        ? createHash("sha256").update(seo.visibleText.toLowerCase()).digest("hex")
        : null,
      responseBytes: bytes,
    });
    return page;
  } catch (error) {
    if (options.signal?.aborted) throw error;
    page.error = error instanceof Error ? error.message : String(error);
    if (error instanceof RequestFailure) page.redirectChain = error.redirectChain;
    return page;
  }
}

function documentBase(baseHref: string | null, responseUrl: string): string {
  if (baseHref === null) return responseUrl;
  try {
    const base = new URL(baseHref, responseUrl);
    // Browsers ignore data: and javascript: base URLs.
    return base.protocol === "data:" || base.protocol === "javascript:" ? responseUrl : base.href;
  } catch {
    return responseUrl;
  }
}

function populateRenderedPage(page: PageSnapshot, rendered: PageRenderResult, requestUrl: string, siteOrigin: string, includeQuery: boolean, trailingSlash: "preserve" | "strip"): PageSnapshot {
  const contentType = rendered.headers["content-type"] ?? "text/html";
  const finalUrl = normalizeUrl(rendered.finalUrl, undefined, { includeQuery: true });
  page.finalUrl = finalUrl;
  page.status = rendered.status;
  page.contentType = contentType;
  page.xRobotsTag = rendered.headers["x-robots-tag"] ?? null;
  page.redirectChain = rendered.redirectChain;
  if (!isHtmlContentType(contentType)) return page;
  const seo = extractSeoData(rendered.html);
  const baseUrl = documentBase(seo.baseHref, rendered.finalUrl || requestUrl);
  const canonical = seo.canonical ? normalizeUrl(seo.canonical, baseUrl, { includeQuery: true }) : null;
  const links = [...new Set(seo.links.map((link) => normalizeUrl(link, baseUrl, { includeQuery, trailingSlash })).filter((link): link is string => Boolean(link)))].sort();
  Object.assign(page, {
    ...seo,
    visibleText: undefined,
    baseHref: undefined,
    canonical,
    canonicalRaw: seo.canonical,
    links,
    internalLinks: links.filter((link) => isSameOrigin(link, siteOrigin)),
    externalLinks: links.filter((link) => !isSameOrigin(link, siteOrigin)),
    hreflang: seo.hreflang.map((item) => ({ lang: item.lang, url: normalizeUrl(item.url, baseUrl, { includeQuery: true }) })),
    contentHash: seo.visibleText ? createHash("sha256").update(seo.visibleText.toLowerCase()).digest("hex") : null,
    responseBytes: rendered.responseBytes,
  });
  return page;
}

function withDefaults(raw: CrawlerOptions = {}): InternalOptions {
  const requestDelay = raw.requestDelay ?? raw.delay ?? 100;
  const providedGate = raw.requestGate as ((url?: string) => Promise<void>) | undefined;
  return {
    ...raw,
    maxPages: raw.maxPages ?? 100,
    concurrency: Math.max(1, raw.concurrency ?? 5),
    timeout: raw.timeout ?? 10_000,
    includeQuery: raw.includeQuery ?? false,
    trailingSlash: raw.trailingSlash ?? "preserve",
    respectRobots: raw.respectRobots ?? true,
    sitemap: raw.sitemap ?? null,
    sitemapData: raw.sitemapData ?? null,
    userAgent: raw.userAgent ?? DEFAULT_USER_AGENT,
    requestDelay,
    requestGate: providedGate ? async (url) => providedGate(url) : createPerOriginRequestGate(requestDelay),
    maxRedirects: raw.maxRedirects ?? 10,
    maxResponseBytes: raw.maxResponseBytes ?? 5 * 1024 * 1024,
    retries: raw.retries ?? 2,
    fetch: raw.fetch ?? globalThis.fetch,
    logger: raw.logger ?? NOOP_LOGGER,
  };
}

async function runPool<T>(
  concurrency: number,
  next: () => Promise<T | null>,
): Promise<T[]> {
  const output: T[] = [];
  const workers = Array.from({ length: concurrency }, async () => {
    while (true) {
      const value = await next();
      if (value === null) return;
      output.push(value);
    }
  });
  await Promise.all(workers);
  return output;
}

export async function fetchPages(urls: string[], rawOptions: CrawlerOptions = {}): Promise<{ pages: PageSnapshot[]; robots: RobotsData }> {
  const options = withDefaults(rawOptions);
  if (urls.length === 0) throw new Error("fetchPages requires at least one URL");
  const firstUrl = urls[0]!;
  const robots: RobotsData = rawOptions.robots ?? await fetchRobots(firstUrl, options);
  const cached = new Map((rawOptions.cachedPages ?? []).map((page: PageSnapshot) => [page.url, page]));
  const pages = new Map<string, PageSnapshot>();
  let cursor = 0;
  const origin = new URL(firstUrl).origin;

  await runPool(options.concurrency, async () => {
    if (options.signal?.aborted || cursor >= urls.length) return null;
    const url = urls[cursor++];
    if (!url) return null;
    const page = cached.get(url) ?? await fetchPage(url, 0, origin, options, robots);
    pages.set(url, page);
    if (!cached.has(url)) await rawOptions.onBatch?.([page]);
    const completed = pages.size;
    rawOptions.onProgress?.(completed, urls.length);
    await emit(options, { type: "progress", completed, total: urls.length, page });
    return page;
  });

  return { pages: urls.map((url) => pages.get(url)).filter((page): page is PageSnapshot => Boolean(page)), robots };
}

export async function crawlSite(inputUrl: string, rawOptions: CrawlerOptions = {}): Promise<ScanResult> {
  const startedAt = Date.now();
  const options = withDefaults(rawOptions);
  const startUrl = normalizeUrl(inputUrl, undefined, { includeQuery: options.includeQuery, trailingSlash: options.trailingSlash });
  if (!startUrl) throw new Error(`invalid start URL: ${inputUrl}`);
  const origin = new URL(startUrl).origin;
  await emit(options, { type: "scan-start", url: startUrl, total: options.maxPages });

  const robots = rawOptions.robots ?? await fetchRobots(startUrl, options);
  let sitemap = options.sitemapData;
  if (!sitemap && options.sitemap) {
    try {
      sitemap = await loadSitemapUrls(options.sitemap, {
        ...options,
        maxUrls: rawOptions.sitemapMaxUrls ?? 50_000,
        siteOrigin: origin,
      });
    } catch (error) {
      sitemap = {
        url: options.sitemap,
        urls: [],
        sitemapCount: 0,
        truncated: false,
        error: error instanceof Error ? error.message : String(error),
      };
      options.logger.warn(`Could not load sitemap ${options.sitemap}: ${sitemap.error}`);
    }
  }
  const seeds = [...new Set(rawOptions.targetUrls ?? [startUrl, ...(sitemap?.urls ?? [])])];
  let frontier: Array<{ url: string; depth: number }> = seeds
    .slice(0, options.maxPages)
    .map((url) => ({ url, depth: 0 }));
  const scheduled = new Set(frontier.map((item) => item.url));
  const cached = new Map((rawOptions.cachedPages ?? []).map((page: PageSnapshot) => [page.url, page]));
  const pages = new Map<string, PageSnapshot>();
  const maxQueueSize = Math.max(options.maxPages * 10, options.maxPages);
  let hasMore = false;

  while (frontier.length > 0 && pages.size < options.maxPages && !options.signal?.aborted) {
    frontier.sort((left, right) => left.url.localeCompare(right.url));
    const remaining = options.maxPages - pages.size;
    const current = frontier.slice(0, remaining);
    if (frontier.length > current.length) hasMore = true;
    let cursor = 0;
    const completed = await runPool(options.concurrency, async () => {
      if (options.signal?.aborted || cursor >= current.length) return null;
      const item = current[cursor++];
      if (!item) return null;
      let page = cached.get(item.url);
      if (!page) {
        try {
          page = await fetchPage(item.url, item.depth, origin, options, robots);
        } catch (error) {
          if (options.signal?.aborted) return null;
          throw error;
        }
      }
      pages.set(item.url, page);
      if (!cached.has(item.url)) {
        await rawOptions.onBatch?.([page]);
        await options.storage?.saveCheckpoint?.(startUrl, page);
        await emit(options, { type: "checkpoint", page, completed: pages.size, total: options.maxPages });
      }
      rawOptions.onProgress?.(pages.size, options.maxPages);
      await emit(options, { type: "page", completed: pages.size, total: options.maxPages, page });
      await emit(options, { type: "progress", completed: pages.size, total: options.maxPages, page });
      return { item, page };
    });

    const next = new Map<string, { url: string; depth: number }>();
    for (const { item, page } of completed.sort((left, right) => left.item.url.localeCompare(right.item.url))) {
      if (rawOptions.targetUrls) continue;
      const discoveredLinks = page.internalLinks?.length
        ? page.internalLinks
        : (page.links ?? []).filter((link) => isSameOrigin(link, origin));
      for (const link of [...discoveredLinks].sort()) {
        if (scheduled.size >= maxQueueSize || scheduled.has(link) || !isCrawlableUrl(link)) continue;
        scheduled.add(link);
        next.set(link, { url: link, depth: item.depth + 1 });
      }
    }
    frontier = [...next.values()];
  }

  const sortedPages = [...pages.values()].sort((left, right) => left.url.localeCompare(right.url));
  const partial = Boolean(options.signal?.aborted);
  const truncated = partial || hasMore || frontier.length > 0 || (sitemap ? sitemap.urls.length > sortedPages.length : false) || (sitemap?.truncated ?? false);
  const result: Omit<ScanResult, "snapshot"> & { snapshot?: ScanResult["snapshot"]; partial: boolean; durationMs: number } = {
    startUrl,
    pages: sortedPages,
    robots,
    sitemap,
    truncated,
    partial,
    durationMs: Date.now() - startedAt,
    options,
  };
  result.snapshot = createBaseline(result);
  if (!partial) await options.storage?.removeCheckpoint?.(startUrl);
  if (partial) await emit(options, { type: "cancelled", completed: sortedPages.length, total: options.maxPages, partial: true });
  else await emit(options, { type: "complete", completed: sortedPages.length, total: options.maxPages });
  return result as ScanResult;
}
