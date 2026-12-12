import { dirname, join, resolve } from "node:path";
import { realpath, stat } from "node:fs/promises";
import {
  audit,
  buildHistorySeries,
  buildLocalComparison,
  buildSiteMetrics,
  diff,
  migrateSnapshot,
  planScan,
  planRetry,
  retryOutcome,
  scan,
  type PageSnapshot,
  type PageRenderer,
  type ReportData,
  type ScanEvent,
  type ScanPlan,
  type ScanResult,
  type SnapshotV2,
  type HistorySeries,
} from "@seo-crawl-audit/core";
import {
  calculateTrendSummary,
  checkpointPathForOutput,
  createFileCheckpointStore,
  inspectFileCheckpoint,
  loadReportSiteMetrics,
  readSnapshot,
  readHistorySnapshots,
  writeReport,
  writeSnapshot,
  writeHistorySnapshot,
} from "@seo-crawl-audit/core/node";
import { createPlaywrightRenderer } from "@seo-crawl-audit/renderer-playwright";
import { scanConfig, type CliValues } from "./args.js";
import { printIssues, summarizeIssues } from "./report.js";
import { checkpointPathForRequestHeaders, requestFetch } from "./request-headers.js";
import { ask, chooseScanPlan, createProgressReporter, health, printHealth, printPreflight, printProgress, printStatus, type ScanSelection } from "./ui.js";

export { headersFromEnvironment } from "./request-headers.js";

const DEFAULT_BASELINE = ".seo-audit.json";
const DEFAULT_REPORT = "seo-audit-report.html";
const DEFAULT_HISTORY_DIRECTORY = ".seo-audit/history";

function validateRendererMode(values: CliValues): void {
  if (values.render !== undefined && values.render !== "http" && values.render !== "playwright") throw new Error("--render must be http or playwright");
}

async function selectedRenderer(values: CliValues): Promise<PageRenderer | undefined> {
  validateRendererMode(values);
  const mode = values.render ?? "http";
  if (mode === "http") return undefined;
  return createPlaywrightRenderer();
}

export async function statusCommand(inputPath: string | undefined, values: CliValues): Promise<number> {
  const snapshotPath = resolve(inputPath ?? values.output ?? DEFAULT_BASELINE);
  const checkpointPath = checkpointPathForRequestHeaders(
    checkpointPathForOutput(snapshotPath),
    values["headers-env"],
  );
  const checkpoint = await inspectFileCheckpoint(checkpointPath);
  let snapshot: SnapshotV2 | null = null;
  try {
    snapshot = await readSnapshot(snapshotPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const result = {
    command: "status",
    snapshot: snapshot ? {
      path: snapshotPath,
      siteUrl: snapshot.siteUrl,
      pages: snapshot.pages.length,
      generatedAt: snapshot.generatedAt,
      partial: snapshot.partial,
      truncated: snapshot.truncated,
    } : null,
    checkpoint,
  };
  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }
  console.log("SEO Crawl Audit status");
  if (snapshot) {
    console.log(`  Snapshot: ${snapshotPath}`);
    console.log(`  Site: ${snapshot.siteUrl}`);
    console.log(`  Last completed result: ${snapshot.pages.length.toLocaleString("en-US")} page(s) at ${snapshot.generatedAt}`);
  } else {
    console.log(`  Snapshot: not found (${snapshotPath})`);
  }
  if (checkpoint.status === "missing") {
    console.log(`  Checkpoint: not found (${checkpointPath})`);
  } else {
    console.log(`  Checkpoint: ${checkpoint.status} (${checkpointPath})`);
    if (checkpoint.siteUrl) console.log(`  Checkpoint site: ${checkpoint.siteUrl}`);
    console.log(`  Saved pages: ${checkpoint.completedPages.toLocaleString("en-US")}`);
    if (checkpoint.updatedAt) console.log(`  Updated: ${checkpoint.updatedAt}`);
    if (checkpoint.message) console.log(`  Detail: ${checkpoint.message}`);
    if (checkpoint.resumable) console.log("  Resume: run the same scan command again to reuse saved pages.");
  }
  return 0;
}

export async function retryCommand(inputs: string[], values: CliValues, signal?: AbortSignal): Promise<number> {
  if (!inputs.length) throw new Error("retry requires one or more source snapshot files");
  if (values.sitemap || values["no-sitemap"] || values["trailing-slash"] === "strip") throw new Error("retry preserves observed URLs and does not accept sitemap or strip options");
  if (values.status !== undefined && !/^\d{3}(,\d{3})*$/.test(values.status)) throw new Error("--status must contain comma-separated HTTP error codes, e.g. 503 or 429,503");
  const snapshots = await Promise.all(inputs.map(input => readSnapshot(resolve(input))));
  const output = resolve(values.output ?? ".seo-audit.retry.json");
  const report = resolve(values.report ?? "seo-audit-retry.html");
  const checkpoint = checkpointPathForRequestHeaders(checkpointPathForOutput(output), values["headers-env"]);
  const identity = async (path: string) => realpath(path).then(async resolved => { const info = await stat(resolved); return `${info.dev}:${info.ino}`; }).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; return path; });
  const sources = await Promise.all(inputs.map(input => identity(resolve(input))));
  for (const target of [output, report, checkpoint]) if (sources.includes(await identity(target))) throw new Error("retry artifacts must not overwrite a source snapshot");
  const baseline = snapshots[0]!;
  const config = scanConfig(baseline.siteUrl, values, baseline);
  const fetch = requestFetch(values["headers-env"], baseline.siteUrl);
  const plan = await planRetry(snapshots, {
    statuses: values.status?.split(",").map(Number), networkErrors: values["retry-network-errors"],
    config: { ...config, respectRobots: !values["ignore-robots"] }, signal, fetch,
  });
  const limit = values.all ? Math.max(1, plan.candidateUrls.length) : plan.config.maxPages;
  const store = values["no-cache"] ? undefined : createFileCheckpointStore(checkpoint);
  const renderer = await selectedRenderer(values);
  const result = await scan(plan, { limit, signal, fetch, checkpointStore: store, resume: !values["no-cache"], retainCheckpoint: true, ...(renderer ? { renderer } : {}) });
  await writeSnapshot(output, result.snapshot);
  const issues = audit(result.snapshot);
  const reportPath = await saveReport({ ...values, report }, reportData(result.snapshot, "scan", issues));
  if (!result.partial) await store?.clearCurrent();
  const summary = { command: "retry", sources: inputs, selected: plan.candidateUrls.length, checked: result.pages.length, remaining: Math.max(0, plan.candidateUrls.length - result.pages.length), siteCoverageComplete: false, outcome: retryOutcome(result.pages), partial: result.partial, output, report: reportPath, severity: summarizeIssues(issues) };
  if (values.json) console.log(JSON.stringify(summary, null, 2));
  else {
    console.log(`Retried ${summary.checked} of ${summary.selected} selected failing URL(s). Unchecked pages were not re-evaluated.`);
    console.log(`Snapshot: ${output}`);
    if (reportPath) console.log(`Report: ${reportPath}`);
  }
  return result.partial ? 130 : 0;
}

function reportEnabled(values: CliValues, force = false): boolean {
  return force || (!values["no-report"] && (values.report !== undefined || (process.stdin.isTTY && process.stdout.isTTY && !values.json)));
}

async function saveReport(values: CliValues, data: ReportData, force = false): Promise<string | null> {
  if (!reportEnabled(values, force)) return null;
  const output = resolve(values.report ?? DEFAULT_REPORT);
  await writeReport(output, data);
  return output;
}

function mapUrl(url: string | null, fromStart: string, toStart: string): string | null {
  if (!url) return url;
  try {
    const source = new URL(fromStart);
    const target = new URL(toStart);
    const candidate = new URL(url);
    if (candidate.origin !== source.origin) return url;
    candidate.protocol = target.protocol;
    candidate.host = target.host;
    const sourceRoot = source.pathname.replace(/\/$/, "");
    const targetRoot = target.pathname.replace(/\/$/, "");
    if (sourceRoot && candidate.pathname.startsWith(sourceRoot)) {
      candidate.pathname = `${targetRoot}${candidate.pathname.slice(sourceRoot.length)}` || "/";
    }
    return candidate.href;
  } catch {
    return url;
  }
}

function mapPage(page: PageSnapshot, fromStart: string, toStart: string): PageSnapshot {
  const mapList = (values: string[]) => values.map((value) => mapUrl(value, fromStart, toStart) ?? value).sort();
  return {
    ...page,
    url: mapUrl(page.url, fromStart, toStart) ?? page.url,
    finalUrl: mapUrl(page.finalUrl, fromStart, toStart),
    canonical: mapUrl(page.canonical, fromStart, toStart),
    canonicalRaw: mapUrl(page.canonicalRaw, fromStart, toStart),
    links: mapList(page.links),
    internalLinks: mapList(page.internalLinks),
    externalLinks: mapList(page.externalLinks),
    images: page.images.map((image) => ({ ...image, src: mapUrl(image.src, fromStart, toStart) })),
    hreflang: page.hreflang.map((alternate) => ({ ...alternate, url: mapUrl(alternate.url, fromStart, toStart) })),
    redirectChain: page.redirectChain.map((redirect) => ({
      ...redirect,
      url: mapUrl(redirect.url, fromStart, toStart) ?? redirect.url,
      location: mapUrl(redirect.location, fromStart, toStart),
    })),
  };
}

function reportData(snapshot: SnapshotV2, mode: "scan" | "check", issues = audit(snapshot), extra: Partial<ReportData> = {}): ReportData {
  return {
    ...(snapshot.retry ? { retry: snapshot.retry } : {}),
    mode,
    startUrl: snapshot.siteUrl,
    generatedAt: snapshot.generatedAt,
    pages: snapshot.pages,
    pageDetails: snapshot.pages,
    issues,
    partial: snapshot.partial,
    complete: !snapshot.partial && !snapshot.truncated,
    engineVersion: snapshot.engineVersion,
    ruleSetVersion: snapshot.ruleSetVersion,
    branding: snapshot.config.report,
    siteMetrics: buildSiteMetrics(snapshot),
    ...extra,
  };
}

async function reportDataWithMetrics(
  snapshot: SnapshotV2,
  mode: "scan" | "check",
  issues: ReturnType<typeof audit>,
  referencePath: string,
  extra: Partial<ReportData> = {},
): Promise<ReportData> {
  const metricsPath = join(dirname(referencePath), ".seo-audit.metrics.json");
  const siteMetrics = await loadReportSiteMetrics(snapshot, metricsPath, {
    onWarning: (message) => console.error(`Warning: ${message}`),
  });
  return reportData(snapshot, mode, issues, { ...extra, siteMetrics });
}

function historyDirectory(values: CliValues, referencePath?: string): string {
  if (values["history-dir"]) return resolve(values["history-dir"]);
  return referencePath ? join(dirname(referencePath), DEFAULT_HISTORY_DIRECTORY) : resolve(DEFAULT_HISTORY_DIRECTORY);
}

async function updateHistory(values: CliValues, snapshot: SnapshotV2, referencePath: string, save: boolean): Promise<HistorySeries | undefined> {
  if (values["no-history"]) return undefined;
  const directory = historyDirectory(values, referencePath);
  if (save && !snapshot.partial) await writeHistorySnapshot(directory, snapshot);
  const records = await readHistorySnapshots(directory, snapshot.siteUrl);
  return buildHistorySeries(records.map((record) => record.snapshot)) ?? undefined;
}

async function resolvePlan(
  url: string,
  values: CliValues,
  baseline: SnapshotV2 | undefined,
  fetch: typeof globalThis.fetch,
  signal?: AbortSignal,
): Promise<ScanPlan> {
  let config = scanConfig(url, values, baseline);
  const output = values.json ? process.stderr : process.stdout;
  const onEvent = (event: ScanEvent) => {
    if (event.type === "plan-start") printStatus(`Preparing crawl plan for ${event.url}`, output);
    if (event.type === "robots") printStatus(
      event.robots.error ? `robots.txt check failed: ${event.robots.error}` : `robots.txt checked (${event.robots.status ?? "unknown status"})`,
      output,
    );
    if (event.type === "sitemap") printStatus(
      event.sitemap
        ? `Sitemap loaded: ${event.candidateCount ?? event.sitemap.urls.length} candidate URL(s)`
        : "No sitemap found; internal-link discovery will be used",
      output,
    );
  };
  let plan = await planScan(config, { signal, fetch, onEvent });
  if (plan.mode === "links" && config.sitemap === "auto" && process.stdin.isTTY && process.stdout.isTTY && !values.json) {
    const entered = await ask("Sitemap was not found. Enter its full URL, or press Enter to crawl internal links: ");
    if (entered) {
      config = { ...config, sitemap: entered };
      plan = await planScan(config, { signal, fetch, onEvent });
    }
  }
  return plan;
}

function selectScan(plan: ScanPlan, values: CliValues): Promise<ScanSelection> | ScanSelection {
  if (plan.candidateCount === null) {
    if (values.all) throw new Error("--all requires a sitemap");
    return { mode: "fixed", target: plan.config.maxPages };
  }
  if (values.all) return { mode: "all", target: plan.candidateCount };
  if (values.pages !== undefined || values["max-pages"] !== undefined) {
    return { mode: "fixed", target: Math.min(plan.config.maxPages, plan.candidateCount) };
  }
  if (process.stdin.isTTY && process.stdout.isTTY && !values.json) return chooseScanPlan(plan.candidateCount);
  return { mode: "fixed", target: Math.min(plan.config.maxPages, plan.candidateCount) };
}

export async function scanCommand(url: string | undefined, values: CliValues, signal?: AbortSignal): Promise<number> {
  if (!url) throw new Error("scan requires a URL");
  validateRendererMode(values);
  const output = resolve(values.output ?? DEFAULT_BASELINE);
  const fetch = requestFetch(values["headers-env"], url);
  const plan = await resolvePlan(url, values, undefined, fetch, signal);
  const selection = await selectScan(plan, values);
  const checkpointPath = checkpointPathForRequestHeaders(
    checkpointPathForOutput(output),
    values["headers-env"],
  );
  const store = values["no-cache"] ? undefined : createFileCheckpointStore(checkpointPath);
  const progressOutput = values.json ? process.stderr : process.stdout;
  printPreflight(plan, selection, Boolean(store), progressOutput);
  const collected = new Map<string, PageSnapshot>();
  const partialReportPath = reportEnabled(values) ? resolve(values.report ?? DEFAULT_REPORT) : null;
  let lastReportAt = 0;
  let lastReportCount = -1;

  const writePartial = async (force = false) => {
    if (!partialReportPath || collected.size === 0) return;
    const now = Date.now();
    if (!force && collected.size - lastReportCount < 100 && now - lastReportAt < 5_000) return;
    const partialSnapshot = migrateSnapshot({
      schemaVersion: 1,
      startUrl: plan.startUrl,
      robots: plan.robots,
      sitemap: plan.sitemap,
      options: { ...plan.config, maxPages: selection.target },
      pages: [...collected.values()],
      partial: true,
      truncated: true,
    });
    await writeReport(partialReportPath, await reportDataWithMetrics(partialSnapshot, "scan", audit(partialSnapshot), output, { partial: true, targetPages: selection.target }));
    lastReportAt = now;
    lastReportCount = collected.size;
  };

  let requested = selection.mode === "step" ? Math.min(100, selection.target) : selection.target;
  let result: ScanResult | null = null;
  let stoppedEarly = false;
  const renderer = await selectedRenderer(values);
  try { while (requested > 0) {
    const progress = createProgressReporter(requested, selection.mode === "step", progressOutput);
    try {
      result = await scan(plan, {
        signal,
        fetch,
        renderer,
        limit: requested,
        checkpointStore: store,
        retainCheckpoint: Boolean(store),
        async onBatch(pages) {
          for (const page of pages) collected.set(page.url, page);
          await writePartial();
        },
        onEvent(event) {
          if (event.type === "scan-start") printStatus(`Starting crawl: up to ${event.total.toLocaleString("en-US")} page(s)`, values.json ? process.stderr : process.stdout);
          if (event.type === "resume") progress.resume(event.completed);
          if (event.type === "resume") printStatus(`Resuming from checkpoint: ${event.completed.toLocaleString("en-US")} page(s) already available`, values.json ? process.stderr : process.stdout);
          if (event.type === "retry") {
            progress.retry();
            printStatus(`Retrying request (attempt ${event.attempt}) after ${event.delayMs} ms`, progressOutput);
          }
          if (event.type === "progress") progress.progress(event.page, event.completed);
          if (event.type === "cancelled") printStatus(`Scan interrupted after ${event.completed.toLocaleString("en-US")} page(s)`, values.json ? process.stderr : process.stdout);
        },
      });
    } finally { progress.stop(); }
    for (const page of result.pages) collected.set(page.url, page);
    await writePartial(true);
    if (result.partial || selection.mode !== "step" || requested >= selection.target) break;
    printHealth(health(result.pages));
    const nextSize = Math.min(100, selection.target - requested);
    const answer = await ask(`Check the next ${nextSize} page(s)? [y/N] `);
    if (!["y", "yes"].includes(answer.toLowerCase())) { stoppedEarly = true; break; }
    requested = Math.min(selection.target, requested + 100);
  } } finally { await renderer?.close?.(); }
  if (!result) throw new Error("scan did not produce a result");

  await writeSnapshot(output, result.snapshot);
  const incomplete = result.partial || stoppedEarly;
  const history = await updateHistory(values, result.snapshot, output, !incomplete);
  const finalReport = incomplete
    ? partialReportPath
    : await saveReport(values, await reportDataWithMetrics(result.snapshot, "scan", audit(result.snapshot), output, history ? { history } : {}));
  if (!incomplete) await store?.clearCurrent();
  const summary = health(result.snapshot.pages);
  if (values.json) {
    console.log(JSON.stringify({
      command: "scan",
      pages: result.snapshot.pages.length,
      truncated: result.snapshot.truncated,
      health: summary,
      output,
      report: finalReport,
      checkpoint: incomplete && store ? checkpointPath : null,
    }, null, 2));
  } else {
    console.log(`Crawled ${result.snapshot.pages.length} page(s)${result.snapshot.truncated ? " (limit reached)" : ""}.`);
    if (result.snapshot.sitemap) console.log(`Loaded ${result.snapshot.sitemap.sitemapCount} sitemap file(s) from ${result.snapshot.sitemap.url}.`);
    printHealth(summary);
    console.log(`Baseline saved to ${output}`);
    if (finalReport) console.log(`HTML report saved to ${finalReport}`);
    if (incomplete && store) console.log(`Resume checkpoint saved to ${checkpointPath}`);
  }
  return result.partial ? 130 : 0;
}

export async function checkCommand(url: string | undefined, values: CliValues, signal?: AbortSignal): Promise<number> {
  validateRendererMode(values);
  const baselinePath = resolve(values.baseline ?? DEFAULT_BASELINE);
  const baseline = await readSnapshot(baselinePath);
  const targetStart = url ?? baseline.siteUrl;
  const fetch = requestFetch(values["headers-env"], targetStart);
  const basePlan = await planScan({ ...scanConfig(targetStart, values, baseline), sitemap: "none" }, { signal, fetch });
  const targets = baseline.pages.map((page) => ({
    baselineUrl: page.url,
    targetUrl: mapUrl(page.url, baseline.siteUrl, basePlan.startUrl) ?? page.url,
  }));
  const targetUrls = [...new Set(targets.map(({ targetUrl }) => targetUrl))];
  const plan: ScanPlan = {
    ...basePlan,
    mode: "sitemap",
    candidateUrls: targetUrls,
    candidateCount: targetUrls.length,
    sitemap: {
      url: `${basePlan.origin}/.seo-audit-targets`,
      urls: targetUrls,
      sitemapCount: 0,
      truncated: false,
      error: null,
    },
  };
  const renderer = await selectedRenderer(values);
  let result: ScanResult;
  try {
    result = await scan(plan, {
      signal,
      fetch,
      renderer,
      limit: targetUrls.length,
      onEvent(event) {
        if (event.type === "scan-start") printStatus(`Starting regression check: ${event.total.toLocaleString("en-US")} page(s)`, values.json ? process.stderr : process.stdout);
        if (event.type === "progress") printProgress(event.completed, targetUrls.length, false, values.json ? process.stderr : process.stdout);
      },
    });
  } finally {
    await renderer?.close?.();
  }
  const checked = new Map(result.pages.map((page) => [page.url, page]));
  const pages = targets.flatMap(({ baselineUrl, targetUrl }) => {
    const page = checked.get(targetUrl);
    return page ? [{ ...page, url: baselineUrl, finalUrl: mapUrl(page.finalUrl, basePlan.startUrl, baseline.siteUrl) }] : [];
  });
  const current = migrateSnapshot({
    ...result.snapshot,
    siteUrl: baseline.siteUrl,
    config: { ...result.snapshot.config, url: baseline.siteUrl },
    sitemap: baseline.sitemap,
    pages,
  });
  const comparison = diff(baseline, current, {
    enabledRules: current.config.enabledRules,
    severityOverrides: current.config.severityOverrides,
    suppressions: current.config.suppressions,
  });
  const issues = comparison.newIssues;
  const summary = summarizeIssues(issues);
  const history = await updateHistory(values, current, baselinePath, !result.partial);
  const report = await saveReport(values, await reportDataWithMetrics(current, "check", issues, baselinePath, { ...comparison, ...(history ? { history } : {}) }));
  if (values.json) console.log(JSON.stringify({ command: "check", baseline: baselinePath, pages: current.pages.length, summary, issues, lifecycle: comparison, report }, null, 2));
  else {
    console.log(`Checked ${current.pages.length} page(s).\n`);
    printIssues(issues);
    if (report) console.log(`HTML report saved to ${report}`);
  }
  if (result.partial) return 130;
  return summary.error > 0 || comparison.budgetExceeded.length > 0 || (values.strict && summary.warning > 0) ? 1 : 0;
}

export async function compareCommand(
  values: CliValues,
  signal?: AbortSignal,
  fixtureFetch?: typeof globalThis.fetch,
): Promise<number> {
  validateRendererMode(values);
  const productionUrl = values.production;
  const previewUrl = values.preview;
  if (!productionUrl || !previewUrl) throw new Error("compare requires --production and --preview URLs");
  const productionFetch = fixtureFetch ?? requestFetch(values["production-headers-env"], productionUrl);
  const previewFetch = fixtureFetch ?? requestFetch(values["preview-headers-env"], previewUrl);

  const productionPlan = await planScan(scanConfig(productionUrl, values), { signal, fetch: productionFetch });
  const selection = await selectScan(productionPlan, values);
  const productionRenderer = await selectedRenderer(values);
  let production: ScanResult;
  try {
    production = await scan(productionPlan, {
      signal,
      fetch: productionFetch,
      renderer: productionRenderer,
      limit: selection.target,
      onEvent(event) {
        if (event.type === "scan-start") printStatus(`Starting production crawl: up to ${event.total.toLocaleString("en-US")} page(s)`, values.json ? process.stderr : process.stdout);
        if (event.type === "progress") printProgress(event.completed, selection.target, false, values.json ? process.stderr : process.stdout);
      },
    });
  } finally {
    await productionRenderer?.close?.();
  }
  if (production.partial) return 130;

  const previewBasePlan = await planScan({ ...scanConfig(previewUrl, values), sitemap: "none" }, { signal, fetch: previewFetch });
  const targetUrls = production.snapshot.pages.map((page) => mapUrl(page.url, productionUrl, previewUrl) ?? page.url);
  const previewPlan: ScanPlan = {
    ...previewBasePlan,
    mode: "sitemap",
    candidateUrls: [...new Set(targetUrls)].sort(),
    candidateCount: targetUrls.length,
    sitemap: {
      url: `${previewBasePlan.origin}/.seo-audit-preview-targets`,
      urls: [...new Set(targetUrls)].sort(),
      sitemapCount: 0,
      truncated: false,
      error: null,
    },
  };
  const previewRenderer = await selectedRenderer(values);
  let preview: ScanResult;
  try {
    preview = await scan(previewPlan, {
      signal,
      fetch: previewFetch,
      renderer: previewRenderer,
      limit: targetUrls.length,
      onEvent(event) {
        if (event.type === "scan-start") printStatus(`Starting preview crawl: ${event.total.toLocaleString("en-US")} page(s)`, values.json ? process.stderr : process.stdout);
        if (event.type === "progress") printProgress(event.completed, targetUrls.length, false, values.json ? process.stderr : process.stdout);
      },
    });
  } finally {
    await previewRenderer?.close?.();
  }
  const previewPages = preview.snapshot.pages.map((page) => mapPage(page, previewUrl, productionUrl));
  const current = migrateSnapshot({
    ...preview.snapshot,
    siteUrl: production.snapshot.siteUrl,
    startUrl: production.snapshot.siteUrl,
    config: { ...preview.snapshot.config, url: production.snapshot.siteUrl },
    robots: {
      ...preview.snapshot.robots,
      url: mapUrl(preview.snapshot.robots.url, previewUrl, productionUrl) ?? preview.snapshot.robots.url,
    },
    sitemap: production.snapshot.sitemap,
    pages: previewPages,
    partial: preview.snapshot.partial,
  });
  const comparison = diff(production.snapshot, current, {
    enabledRules: current.config.enabledRules,
    severityOverrides: current.config.severityOverrides,
    suppressions: current.config.suppressions,
  });
  const issues = comparison.newIssues;
  const summary = summarizeIssues(issues);
  const reportDetails = {
    ...comparison,
    comparison: { kind: "preview" as const, productionUrl, previewUrl },
  };
  const data = fixtureFetch
    ? reportData(current, "check", issues, reportDetails)
    : await reportDataWithMetrics(current, "check", issues, resolve(DEFAULT_BASELINE), reportDetails);
  const report = await saveReport(values, data, true);
  if (values.json) {
    console.log(JSON.stringify({ command: "compare", production: productionUrl, preview: previewUrl, pages: current.pages.length, summary, issues, lifecycle: comparison, report }, null, 2));
  } else {
    console.log(`Compared ${current.pages.length} production page(s) with preview.`);
    printIssues(issues);
    if (report) console.log(`HTML report saved to ${report}`);
  }
  if (preview.partial) return 130;
  return summary.error > 0 || comparison.budgetExceeded.length > 0 || (values.strict && summary.warning > 0) ? 1 : 0;
}

export async function reportCommand(inputPath: string | undefined, values: CliValues): Promise<number> {
  const baselinePath = resolve(inputPath ?? values.baseline ?? DEFAULT_BASELINE);
  const baseline = await readSnapshot(baselinePath);
  const history = await updateHistory(values, baseline, baselinePath, false);
  const report = await saveReport(values, await reportDataWithMetrics(baseline, "scan", audit(baseline), baselinePath, history ? { history } : {}), true);
  if (values.json) console.log(JSON.stringify({ command: "report", baseline: baselinePath, pages: baseline.pages.length, report }, null, 2));
  else console.log(`HTML report saved to ${report}`);
  return 0;
}

export async function historyCommand(siteUrl: string | undefined, values: CliValues): Promise<number> {
  if (Boolean(values.from) !== Boolean(values.to)) throw new Error("history comparison requires both --from and --to");
  const directory = historyDirectory(values);
  const requestedLimit = values["trend-limit"] ?? "20";
  if (!["20", "50", "100"].includes(requestedLimit)) throw new Error("--trend-limit must be 20, 50, or 100");
  const trendLimit = Number(requestedLimit) as 20 | 50 | 100;
  if (values.from && values.to) {
    const previous = await readSnapshot(resolve(values.from));
    const current = await readSnapshot(resolve(values.to));
    if (previous.siteUrl !== current.siteUrl) throw new Error("history snapshots must belong to the same site URL");
    const records = await readHistorySnapshots(directory, current.siteUrl);
    const history = buildHistorySeries([...records.map((record) => record.snapshot), previous, current]);
    const { diff: comparison, summary: comparisonSummary } = buildLocalComparison(previous, current, { evaluatedAt: new Date().toISOString() });
    const report = await saveReport(values, await reportDataWithMetrics(current, "check", comparison.newIssues, resolve(values.to), {
      ...comparison,
      ...(history ? { history } : {}),
    }), true);
    const summary = summarizeIssues(comparison.newIssues);
    if (values.json) console.log(JSON.stringify({ command: "history", from: resolve(values.from), to: resolve(values.to), summary, lifecycle: comparison, comparisonSummary, report,
      trendSummary: await calculateTrendSummary(directory, { siteUrl: current.siteUrl, limit: trendLimit }) }, null, 2));
    else {
      console.log(`Compared local snapshots from ${previous.generatedAt} to ${current.generatedAt}.`);
      console.log(`Coverage: ${comparisonSummary.coverage.common} common pages; ${comparisonSummary.coverage.onlyBefore} only before; ${comparisonSummary.coverage.onlyAfter} only after.`);
      if (comparisonSummary.warnings.length > 0) console.log(`Comparison warnings: ${comparisonSummary.warnings.join(", ")}`);
      if (comparisonSummary.unverified.length > 0) console.log(`${comparisonSummary.unverified.length} apparent resolution(s) could not be verified.`);
      printIssues(comparison.newIssues);
      if (report) console.log(`HTML report saved to ${report}`);
    }
    return 0;
  }

  let normalizedSiteUrl: string | undefined;
  if (siteUrl) {
    try { normalizedSiteUrl = new URL(siteUrl).href; } catch { throw new Error("history URL must be an HTTP(S) URL"); }
  }
  let records = await readHistorySnapshots(directory, normalizedSiteUrl);
  if (records.length === 0) throw new Error(`no local history snapshots found in ${directory}`);
  if (!normalizedSiteUrl) {
    const latestSiteUrl = records.at(-1)!.snapshot.siteUrl;
    records = records.filter((record) => record.snapshot.siteUrl === latestSiteUrl);
  }
  const latest = records.at(-1)!;
  const history = buildHistorySeries(records.map((record) => record.snapshot));
  const report = await saveReport(values, await reportDataWithMetrics(latest.snapshot, "scan", audit(latest.snapshot), latest.path, history ? { history } : {}), true);
  const points = history?.points ?? [];
  if (values.json) console.log(JSON.stringify({ command: "history", directory, snapshots: records.map((record, index) => ({ path: record.path, ...points[index] })), report,
    trendSummary: await calculateTrendSummary(directory, { siteUrl: latest.snapshot.siteUrl, limit: trendLimit }) }, null, 2));
  else {
    console.log(`Local history for ${latest.snapshot.siteUrl}:`);
    for (const [index, record] of records.entries()) {
      const point = points[index];
      console.log(`  ${record.snapshot.generatedAt}  ${point?.pages ?? record.snapshot.pages.length} pages  ${point?.errors ?? 0} errors  ${point?.warnings ?? 0} warnings  ${record.path}`);
    }
    if (report) console.log(`HTML report saved to ${report}`);
  }
  return 0;
}
