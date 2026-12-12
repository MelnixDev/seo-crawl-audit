import { crawlSite } from "./crawler.js";
import { createHash } from "node:crypto";
import { createBaseline } from "./baseline.js";
import { resolveConfig } from "./config.js";
import { createPerOriginRequestGate } from "./request-gate.js";
import { planScan } from "./planning.js";
import type {
  CheckpointIdentity,
  PageSnapshot,
  RobotsState,
  ScanConfigInput,
  ScanEvent,
  ScanOptions,
  ScanPlan,
  ScanResult,
  SitemapState,
} from "./types.js";
import { normalizeUrl } from "./urls.js";

function isPlan(input: ScanConfigInput | ScanPlan): input is ScanPlan {
  return "planVersion" in input;
}

function checkpointIdentity(plan: ScanPlan, rendererId?: string): CheckpointIdentity {
  return {
    schemaVersion: 2,
    pageSchemaVersion: 2,
    siteUrl: plan.startUrl,
    sitemapUrl: plan.sitemap?.url ?? null,
    includeQuery: plan.config.includeQuery,
    trailingSlash: plan.config.trailingSlash,
    respectRobots: plan.config.respectRobots,
    timeout: plan.config.timeout,
    maxRedirects: plan.config.maxRedirects,
    maxResponseBytes: plan.config.maxResponseBytes,
    userAgent: plan.userAgent,
    ...(rendererId ? { rendererId } : {}),
    ...(plan.retry ? { retrySelectionHash: createHash("sha256").update(JSON.stringify(plan.retry)).digest("hex") } : {}),
  };
}

function reusableCheckpointPage(page: PageSnapshot): boolean {
  return !page.error && (page.status === null || page.status < 500);
}

/**
 * Run a local crawl through the stable engine API.
 *
 * Network access is performed through the injected fetch function and, when
 * explicitly selected, the injected page renderer. No crawl data is uploaded
 * elsewhere by core.
 */
export async function scan(
  input: ScanConfigInput | ScanPlan,
  options: ScanOptions = {},
): Promise<ScanResult> {
  let plannedRobots: RobotsState | null = null;
  let plannedSitemap: SitemapState | null = null;
  let plan: ScanPlan;
  try {
    plan = isPlan(input) ? input : await planScan(input, {
      ...options,
      async onEvent(event: ScanEvent) {
        if (event.type === "robots") plannedRobots = event.robots;
        if (event.type === "sitemap") plannedSitemap = event.sitemap;
        await options.onEvent?.(event);
      },
    });
  } catch (error) {
    if (isPlan(input) || !options.signal?.aborted) throw error;
    const config = resolveConfig(input);
    const startUrl = normalizeUrl(config.url, undefined, { includeQuery: config.includeQuery, trailingSlash: config.trailingSlash });
    if (!startUrl) throw new Error(`invalid start URL: ${config.url}`, { cause: error });
    const robots = plannedRobots ?? {
      url: new URL("/robots.txt", startUrl).href,
      status: null,
      sha256: null,
      error: "Scan cancelled before robots.txt planning completed",
      denyAll: false,
    };
    const snapshot = createBaseline({
      startUrl,
      pages: [],
      robots,
      sitemap: plannedSitemap,
      options: config,
      partial: true,
      truncated: true,
    });
    await options.checkpointStore?.flush?.();
    await options.onEvent?.({ type: "cancelled", completed: 0, total: config.maxPages, partial: true });
    return {
      snapshot,
      startUrl,
      pages: [],
      robots,
      sitemap: plannedSitemap,
      truncated: true,
      partial: true,
      durationMs: 0,
      options: config,
    };
  }
  if (plan.planVersion !== 1) throw new Error(`unsupported scan plan version: ${String(plan.planVersion)}`);
  const limit = options.limit ?? plan.config.maxPages;
  if (!Number.isInteger(limit) || limit <= 0) throw new Error("scan limit must be a positive integer");
  const config = { ...plan.config, maxPages: limit };
  const requestGate = createPerOriginRequestGate(config.delay);
  const identity = checkpointIdentity(plan, options.renderer?.id);
  const checkpoint = options.checkpointStore && options.resume !== false
    ? await options.checkpointStore.load(identity)
    : null;
  const cachedPages = [
    ...(options.cachedPages ?? []),
    ...(checkpoint?.pages.filter(reusableCheckpointPage) ?? []),
  ];
  const targets = plan.retry ? new Set(plan.candidateUrls) : null;
  const uniqueCachedPages = [...new Map(cachedPages.filter(page => !targets || targets.has(page.url)).map((page) => [page.url, page])).values()];
  if (uniqueCachedPages.length > 0) {
    await options.onEvent?.({ type: "resume", completed: uniqueCachedPages.length, total: limit });
  }

  const result = await crawlSite(plan.startUrl, {
    ...options,
    ...(plan.retry ? { targetUrls: plan.candidateUrls } : {}),
    maxPages: limit,
    concurrency: config.concurrency,
    requestDelay: config.delay,
    timeout: config.timeout,
    respectRobots: config.respectRobots,
    includeQuery: config.includeQuery,
    trailingSlash: config.trailingSlash,
    maxRedirects: config.maxRedirects,
    maxResponseBytes: config.maxResponseBytes,
    enabledRules: config.enabledRules,
    ...(config.structuredData !== undefined ? { structuredData: config.structuredData } : {}),
    ...(config.languages !== undefined ? { languages: config.languages } : {}),
    severityOverrides: config.severityOverrides,
    suppressions: config.suppressions,
    regressionBudgets: config.regressionBudgets,
    report: config.report,
    requestGate,
    robots: plan.robots,
    sitemap: plan.sitemap?.url ?? null,
    sitemapData: plan.sitemap,
    userAgent: plan.userAgent,
    cachedPages: uniqueCachedPages,
    async onBatch(pages: PageSnapshot[]) {
      for (const page of pages) await options.checkpointStore?.append(identity, page);
      await options.onBatch?.(pages);
    },
  });

  await options.checkpointStore?.flush?.();
  if (plan.retry) {
    result.snapshot.retry = plan.retry;
    // This snapshot is deliberately a subset, never a new full-site baseline.
    result.truncated = true;
    result.snapshot.truncated = true;
  }
  if (!result.partial && !options.retainCheckpoint) {
    await options.checkpointStore?.clear(identity);
  }
  return result;
}
