import {
  audit,
  buildLocalComparison,
  buildSiteMetrics,
  diff,
  getRuleDefinitions,
  planScan,
  planRetry,
  parseTitleManifest,
  verifyTitleManifest,
  retryOutcome,
  selectRetryUrls,
  resolveConfig,
  scan,
  ENGINE_VERSION,
  RULE_SET_VERSION,
  type DiffResult,
  type Issue,
  type ReportData,
  type ScanConfigV1,
  type ScanPlan,
  type SnapshotV2,
} from "@seo-crawl-audit/core";
import {
  calculateTrendSummary,
  createFileCheckpointStore,
  findConfigFile,
  loadConfig,
  readSnapshot,
  writeReport,
  writeSnapshot,
} from "@seo-crawl-audit/core/node";
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
import { assertRealWorkspacePath, workspacePath, relativeArtifact } from "./paths.js";
import { authenticatedCheckpointPath, requestFetch } from "./request-headers.js";

export interface ToolContext {
  root: string;
  signal?: AbortSignal;
  fetch?: typeof globalThis.fetch;
}

interface CommonInput {
  retryFrom?: string | string[] | undefined;
  retryStatuses?: number[] | undefined;
  retryNetworkErrors?: boolean | undefined;
  url?: string | undefined;
  config?: string | undefined;
  maxPages?: number | undefined;
  concurrency?: number | undefined;
  delay?: number | undefined;
  timeout?: number | undefined;
  sitemap?: string | undefined;
  includeQuery?: boolean | undefined;
  trailingSlash?: "preserve" | "strip" | undefined;
  respectRobots?: boolean | undefined;
  headersEnv?: string | undefined;
}

interface ScanToolInput extends CommonInput {
  fullSitemap?: boolean | undefined;
  confirmLargeScan?: boolean | undefined;
  confirmationId?: string | undefined;
  output?: string | undefined;
  report?: string | undefined;
  checkpoint?: string | undefined;
  resume?: boolean | undefined;
}

interface CheckToolInput extends CommonInput {
  confirmLargeScan?: boolean | undefined;
  confirmationId?: string | undefined;
  baseline?: string | undefined;
  output?: string | undefined;
  report?: string | undefined;
  checkpoint?: string | undefined;
  resume?: boolean | undefined;
}

interface VerifyTitlesToolInput extends Pick<CommonInput, "config" | "concurrency" | "delay" | "timeout" | "respectRobots" | "headersEnv"> {
  manifest: string;
  output?: string | undefined;
  confirmLargeScan?: boolean | undefined;
  confirmationId?: string | undefined;
}

const LARGE_SCAN_THRESHOLD = 5_000;
const MAX_TOOL_PAGES = 50_000;

function estimatedSeconds(pages: number, delay: number, concurrency: number): number {
  const gateBoundMs = pages * Math.max(0, delay);
  const workerBoundMs = pages * (Math.max(0, delay) + 250) / Math.max(1, concurrency);
  return Math.ceil(Math.max(gateBoundMs, workerBoundMs) / 1_000);
}

type ConfirmationPlan = Pick<ScanPlan, "startUrl" | "sitemap" | "candidateCount" | "config" | "retry">;

function confirmationId(plan: ConfirmationPlan, limit: number, manifestDigest?: string): string {
  const identity = JSON.stringify({
    startUrl: plan.startUrl,
    sitemapUrl: plan.sitemap?.url ?? null,
    candidateCount: plan.candidateCount,
    limit,
    concurrency: plan.config.concurrency,
    delay: plan.config.delay,
    timeout: plan.config.timeout,
    respectRobots: plan.config.respectRobots,
    includeQuery: plan.config.includeQuery,
    trailingSlash: plan.config.trailingSlash,
    maxRedirects: plan.config.maxRedirects,
    maxResponseBytes: plan.config.maxResponseBytes,
    ...(plan.retry ? { retry: plan.retry } : {}),
    ...(manifestDigest ? { manifestDigest } : {}),
  });
  return createHash("sha256").update(identity).digest("hex").slice(0, 24);
}

function largeScanPreflight(
  plan: ConfirmationPlan,
  limit: number,
  input: Pick<ScanToolInput, "confirmLargeScan" | "confirmationId">,
  toolName: "seo_audit_scan" | "seo_audit_check" | "seo_audit_verify_titles",
  manifestDigest?: string,
): Record<string, unknown> | null {
  if (limit > MAX_TOOL_PAGES) throw new Error(`scans are limited to ${MAX_TOOL_PAGES.toLocaleString("en-US")} pages`);
  if (limit <= LARGE_SCAN_THRESHOLD) return null;
  const expectedConfirmationId = confirmationId(plan, limit, manifestDigest);
  if (input.confirmLargeScan === true && input.confirmationId === expectedConfirmationId) return null;
  return {
    status: "confirmation-required",
    requiresConfirmation: true,
    candidateCount: plan.candidateCount,
    requestedPages: limit,
    confirmationId: expectedConfirmationId,
    concurrency: plan.config.concurrency,
    delay: plan.config.delay,
    estimatedSeconds: estimatedSeconds(limit, plan.config.delay, plan.config.concurrency),
    estimateAssumptionMs: 250,
    message: `This operation may request up to ${limit.toLocaleString("en-US")} pages, plus redirects and retries. Call ${toolName} again with unchanged load parameters, confirmLargeScan set to true, and this confirmationId. Duration is approximate and assumes 250 ms responses.`,
  };
}

async function localPath(context: ToolContext, requested: string | undefined, fallback: string): Promise<string> {
  const path = workspacePath(context.root, requested, fallback);
  await assertRealWorkspacePath(context.root, path);
  return path;
}

async function checkpointPath(context: ToolContext, requested: string | undefined, headersEnv: string | undefined): Promise<string> {
  const path = authenticatedCheckpointPath(await localPath(context, requested, ".seo-audit.checkpoint.ndjson"), headersEnv);
  await assertRealWorkspacePath(context.root, path);
  return path;
}

function requireUrl(url: string | undefined): string {
  if (!url) throw new Error("url is required (or provide a config file with url)");
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("url must be a valid HTTP(S) URL"); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("url must use http or https");
  return parsed.href;
}

async function inputConfig(context: ToolContext, input: CommonInput, fallbackUrl?: string): Promise<ScanConfigV1> {
  const configPath = input.config
    ? await localPath(context, input.config, "seo-audit.config.json")
    : await findConfigFile(context.root);
  if (configPath) await assertRealWorkspacePath(context.root, configPath);
  const file = await loadConfig(configPath);
  const url = requireUrl(input.url ?? fallbackUrl ?? file.url);
  return resolveConfig({
    url,
    ...(input.maxPages === undefined ? {} : { maxPages: input.maxPages }),
    ...(input.concurrency === undefined ? {} : { concurrency: input.concurrency }),
    ...(input.delay === undefined ? {} : { delay: input.delay }),
    ...(input.timeout === undefined ? {} : { timeout: input.timeout }),
    ...(input.sitemap === undefined ? {} : { sitemap: input.sitemap }),
    ...(input.includeQuery === undefined ? {} : { includeQuery: input.includeQuery }),
    ...(input.trailingSlash === undefined ? {} : { trailingSlash: input.trailingSlash }),
    ...(input.respectRobots === undefined ? {} : { respectRobots: input.respectRobots }),
  }, file);
}

function summary(snapshot: SnapshotV2) {
  const issues = audit(snapshot);
  return {
    pages: snapshot.pages.length,
    affectedPages: new Set(issues.map((issue) => issue.url)).size,
    issues: issues.length,
    severity: issues.reduce((counts, issue) => ({ ...counts, [issue.severity]: (counts[issue.severity] ?? 0) + 1 }), { error: 0, warning: 0, info: 0 } as Record<string, number>),
    partial: snapshot.partial,
    truncated: snapshot.truncated,
  };
}

function reportData(snapshot: SnapshotV2, issues: Issue[], mode: "scan" | "check", extra: Partial<ReportData> = {}): ReportData {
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

async function ensureParents(...paths: string[]): Promise<void> {
  await Promise.all([...new Set(paths.map(dirname))].map((directory) => mkdir(directory, { recursive: true })));
}

export async function rulesTool(): Promise<Record<string, unknown>> {
  return {
    engineVersion: ENGINE_VERSION,
    ruleSetVersion: RULE_SET_VERSION,
    rules: getRuleDefinitions().map((rule) => ({
      ...rule,
      documentationUrl: `https://github.com/MelnixDev/seo-crawl-audit/blob/main/docs/rules.md#${rule.id}`,
    })),
  };
}

export async function historyTool(context: ToolContext, input: { url?: string | undefined; historyDir?: string | undefined; limit?: 20 | 50 | 100 | undefined; ruleId?: string | undefined; template?: string | undefined }): Promise<Record<string, unknown>> {
  const directory = await localPath(context, input.historyDir, ".seo-audit/history");
  const summary = await calculateTrendSummary(directory, {
    ...(input.url ? { siteUrl: requireUrl(input.url) } : {}),
    ...(input.limit ? { limit: input.limit } : {}),
    ...(input.ruleId ? { ruleId: input.ruleId } : {}),
    ...(input.template ? { template: input.template } : {}),
    ...(context.signal ? { signal: context.signal } : {}),
  });
  return { trendSummary: summary };
}

async function toolPlan(context: ToolContext, input: CommonInput) {
  if (input.retryFrom !== undefined) {
    if (input.sitemap !== undefined || input.includeQuery === false || input.trailingSlash === "strip") throw new Error("retry preserves observed URLs and cannot be combined with sitemap or URL-collapsing options");
    const files = typeof input.retryFrom === "string" ? [input.retryFrom] : input.retryFrom;
    const snapshots = await Promise.all(files.map(async file => readSnapshot(await localPath(context, file, ""))));
    selectRetryUrls(snapshots, { statuses: input.retryStatuses, networkErrors: input.retryNetworkErrors });
    const config = await inputConfig(context, { ...input, sitemap: "none", includeQuery: true, trailingSlash: "preserve" }, snapshots[0]?.siteUrl);
    return planRetry(snapshots, { statuses: input.retryStatuses, networkErrors: input.retryNetworkErrors, config, signal: context.signal, fetch: requestFetch(input.headersEnv, config.url, context.fetch) });
  }
  if (input.retryStatuses !== undefined || input.retryNetworkErrors !== undefined) throw new Error("retry filters require retryFrom");
  const config = await inputConfig(context, input);
  return planScan(config, { signal: context.signal, fetch: requestFetch(input.headersEnv, config.url, context.fetch) });
}

function retrySummary(plan: Awaited<ReturnType<typeof planScan>>, checked = 0) {
  return plan.retry ? { retry: { sourceSnapshots: plan.retry.sourceSnapshots, sourcePages: plan.retry.sourcePages, statuses: plan.retry.statuses, networkErrors: plan.retry.networkErrors, selected: plan.retry.urls.length, checked, remaining: Math.max(0, plan.retry.urls.length - checked), siteCoverageComplete: false } } : {};
}

export async function planTool(context: ToolContext, input: CommonInput): Promise<Record<string, unknown>> {
  const plan = await toolPlan(context, input);
  return {
    planVersion: plan.planVersion,
    startUrl: plan.startUrl,
    origin: plan.origin,
    mode: plan.mode,
    ...retrySummary(plan),
    candidateCount: plan.candidateCount,
    robots: { url: plan.robots.url, status: plan.robots.status, error: plan.robots.error, denyAll: plan.robots.denyAll ?? false },
    sitemap: plan.sitemap ? { url: plan.sitemap.url, count: plan.sitemap.urls.length, truncated: plan.sitemap.truncated, error: plan.sitemap.error ?? null } : null,
    config: { maxPages: plan.config.maxPages, concurrency: plan.config.concurrency, delay: plan.config.delay, timeout: plan.config.timeout, respectRobots: plan.config.respectRobots, includeQuery: plan.config.includeQuery, trailingSlash: plan.config.trailingSlash },
  };
}

export async function scanTool(context: ToolContext, input: ScanToolInput): Promise<Record<string, unknown>> {
  if (input.retryFrom !== undefined && input.fullSitemap) throw new Error("retryFrom cannot be combined with fullSitemap");
  const plan = await toolPlan(context, input);
  const config = plan.config;
  const fetch = requestFetch(input.headersEnv, config.url, context.fetch);
  let limit = input.maxPages ?? config.maxPages;
  if (input.fullSitemap) {
    if (plan.mode !== "sitemap" || plan.candidateCount === null) {
      throw new Error("fullSitemap requires a discovered sitemap; use maxPages for link discovery");
    }
    if (plan.sitemap?.truncated || plan.candidateCount > MAX_TOOL_PAGES) {
      throw new Error(`full sitemap scans are limited to ${MAX_TOOL_PAGES.toLocaleString("en-US")} URLs`);
    }
    limit = plan.candidateCount;
  }
  const preflight = largeScanPreflight(plan, limit, input, "seo_audit_scan");
  if (preflight) return preflight;
  const output = await localPath(context, input.output, plan.retry ? ".seo-audit.retry.json" : ".seo-audit.json");
  const report = await localPath(context, input.report, plan.retry ? "seo-audit-retry.html" : "seo-audit-report.html");
  const checkpoint = await checkpointPath(context, input.checkpoint ?? (plan.retry ? ".seo-audit.retry.checkpoint.ndjson" : undefined), input.headersEnv);
  if (input.retryFrom !== undefined) {
    const identity = async (path: string) => realpath(path).then(async resolved => { const info = await stat(resolved); return `${info.dev}:${info.ino}`; }).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; return path; });
    const sources = await Promise.all((typeof input.retryFrom === "string" ? [input.retryFrom] : input.retryFrom).map(async file => identity(await localPath(context, file, ""))));
    for (const target of [output, report, checkpoint]) if (sources.includes(await identity(target))) throw new Error("retry artifacts must not overwrite a source snapshot");
  }
  await ensureParents(output, report, checkpoint);
  const store = createFileCheckpointStore(checkpoint);
  const result = await scan(plan, {
    signal: context.signal,
    limit,
    resume: input.resume !== false,
    checkpointStore: store,
    retainCheckpoint: true,
    fetch,
  });
  await writeSnapshot(output, result.snapshot);
  const issues = audit(result.snapshot);
  await writeReport(report, reportData(result.snapshot, issues, "scan"));
  if (!result.partial) await store.clearCurrent();
  return { ...summary(result.snapshot), ...retrySummary(plan, result.snapshot.pages.length), ...(plan.retry ? { outcome: retryOutcome(result.pages) } : {}), startUrl: result.startUrl, artifacts: { snapshot: relativeArtifact(context.root, output), report: relativeArtifact(context.root, report), checkpoint: result.partial ? relativeArtifact(context.root, checkpoint) : null } };
}

export async function verifyTitlesTool(context: ToolContext, input: VerifyTitlesToolInput): Promise<Record<string, unknown>> {
  const manifestPath = await localPath(context, input.manifest, "");
  const manifest = parseTitleManifest(JSON.parse(await readFile(manifestPath, "utf8")));
  const config = await inputConfig(context, input, manifest.siteUrl);
  const digest = createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
  const count = manifest.pages.length;
  const preflight = largeScanPreflight(
    { startUrl: manifest.siteUrl, config, candidateCount: count, sitemap: null },
    count, input, "seo_audit_verify_titles", digest,
  );
  if (preflight) return preflight;

  const output = await localPath(context, input.output, `seo-title-verification-${Date.now()}.json`);
  const existing = await stat(output).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return false;
    throw error;
  });
  if (existing) throw new Error("title report output already exists; choose a fresh path");
  const result = await verifyTitleManifest(manifest, {
    concurrency: config.concurrency,
    delay: config.delay,
    timeout: config.timeout,
    maxResponseBytes: config.maxResponseBytes,
    maxRedirects: config.maxRedirects,
    respectRobots: config.respectRobots,
    fetch: requestFetch(input.headersEnv, manifest.siteUrl, context.fetch),
    ...(context.signal ? { signal: context.signal } : {}),
  });
  await mkdir(dirname(output), { recursive: true });
  await assertRealWorkspacePath(context.root, output);
  await writeFile(output, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
  return {
    status: result.unverified.length ? "incomplete" : result.mismatches.length ? "mismatch" : "pass",
    total: result.total,
    checked: result.checked,
    matching: result.matching,
    mismatches: result.mismatches.length,
    unverified: result.unverified.length,
    report: relativeArtifact(context.root, output),
  };
}

export async function checkTool(context: ToolContext, input: CheckToolInput): Promise<Record<string, unknown>> {
  if (input.retryFrom !== undefined || input.retryStatuses !== undefined || input.retryNetworkErrors !== undefined) throw new Error("use seo_audit_scan with retryFrom for targeted retries");
  const baselinePath = await localPath(context, input.baseline, ".seo-audit.json");
  const baseline = await readSnapshot(baselinePath);
  const config = await inputConfig(context, input, baseline.siteUrl);
  const fetch = requestFetch(input.headersEnv, config.url, context.fetch);
  const plan = await planScan(config, { signal: context.signal, fetch });
  const limit = input.maxPages ?? config.maxPages;
  const preflight = largeScanPreflight(plan, limit, input, "seo_audit_check");
  if (preflight) return preflight;
  const output = await localPath(context, input.output, ".seo-audit.current.json");
  const report = await localPath(context, input.report, "seo-audit-check.html");
  const checkpoint = await checkpointPath(context, input.checkpoint, input.headersEnv);
  await ensureParents(output, report, checkpoint);
  const store = createFileCheckpointStore(checkpoint);
  const result = await scan(plan, { signal: context.signal, limit, resume: input.resume !== false, checkpointStore: store, retainCheckpoint: true, fetch });
  await writeSnapshot(output, result.snapshot);
  const comparison = diff(baseline, result.snapshot);
  await writeReport(report, reportData(result.snapshot, comparison.issues, "check", {
    newIssues: comparison.newIssues, ongoingIssues: comparison.ongoingIssues, resolvedIssues: comparison.resolvedIssues, unchangedIssues: comparison.unchangedIssues, complete: comparison.complete,
  }));
  if (!result.partial) await store.clearCurrent();
  return {
    baseline: relativeArtifact(context.root, baselinePath),
    ...summary(result.snapshot),
    complete: comparison.complete,
    lifecycle: { new: comparison.newIssues.length, ongoing: comparison.ongoingIssues.length, resolved: comparison.resolvedIssues.length, unchanged: comparison.unchangedIssues.length },
    budgetExceeded: comparison.budgetExceeded,
    artifacts: { snapshot: relativeArtifact(context.root, output), report: relativeArtifact(context.root, report), checkpoint: result.partial ? relativeArtifact(context.root, checkpoint) : null },
  };
}

function issueMatches(issue: Issue, input: { query?: string | undefined; severity?: string | undefined; rule?: string | undefined; owner?: string | undefined; lifecycle?: string | undefined }): boolean {
  return (!input.query || `${issue.url} ${issue.message}`.toLowerCase().includes(input.query.toLowerCase()))
    && (!input.severity || issue.severity === input.severity)
    && (!input.rule || issue.ruleId === input.rule)
    && (!input.owner || issue.owner === input.owner)
    && (!input.lifecycle || issue.lifecycle === input.lifecycle);
}

export async function issuesTool(context: ToolContext, input: { snapshot?: string | undefined; baseline?: string | undefined; query?: string | undefined; severity?: string | undefined; rule?: string | undefined; owner?: string | undefined; lifecycle?: string | undefined; offset?: number | undefined; limit?: number | undefined }): Promise<Record<string, unknown>> {
  const currentPath = await localPath(context, input.snapshot, ".seo-audit.json");
  const current = await readSnapshot(currentPath);
  const comparison = input.baseline ? diff(await readSnapshot(await localPath(context, input.baseline, ".seo-audit.json")), current) : null;
  const all = comparison ? [...comparison.newIssues, ...comparison.ongoingIssues, ...comparison.resolvedIssues, ...comparison.unchangedIssues] : audit(current);
  const filtered = all.filter((issue) => issueMatches(issue, input));
  const offset = Math.max(0, input.offset ?? 0);
  const limit = Math.min(100, Math.max(1, input.limit ?? 20));
  return { snapshot: relativeArtifact(context.root, currentPath), total: filtered.length, offset, limit, hasMore: offset + limit < filtered.length, issues: filtered.slice(offset, offset + limit) };
}

export async function compareTool(context: ToolContext, input: { production?: string | undefined; preview?: string | undefined; report?: string | undefined }): Promise<Record<string, unknown>> {
  const productionPath = await localPath(context, input.production, ".seo-audit.json");
  const previewPath = await localPath(context, input.preview, ".seo-audit.current.json");
  const production = await readSnapshot(productionPath);
  const preview = await readSnapshot(previewPath);
  const localComparison = production.siteUrl === preview.siteUrl
    ? buildLocalComparison(production, preview, { evaluatedAt: new Date().toISOString() })
    : null;
  const comparison = localComparison?.diff ?? diff(production, preview);
  const comparisonSummary = localComparison ? { comparisonSummary: localComparison.summary } : {};
  if (input.report !== undefined) {
    const report = await localPath(context, input.report, "seo-audit-compare.html");
    await ensureParents(report);
    await writeReport(report, reportData(preview, comparison.issues, "check", {
      newIssues: comparison.newIssues, ongoingIssues: comparison.ongoingIssues, resolvedIssues: comparison.resolvedIssues,
      unchangedIssues: comparison.unchangedIssues, complete: comparison.complete,
    }));
    return { ...diffSummary(comparison), ...comparisonSummary, production: relativeArtifact(context.root, productionPath), preview: relativeArtifact(context.root, previewPath), report: relativeArtifact(context.root, report) };
  }
  return { ...diffSummary(comparison), ...comparisonSummary, production: relativeArtifact(context.root, productionPath), preview: relativeArtifact(context.root, previewPath) };
}

export async function reportTool(context: ToolContext, input: { snapshot?: string | undefined; output?: string | undefined }): Promise<Record<string, unknown>> {
  const snapshotPath = await localPath(context, input.snapshot, ".seo-audit.json");
  const output = await localPath(context, input.output, "seo-audit-report.html");
  const snapshot = await readSnapshot(snapshotPath);
  await ensureParents(output);
  await writeReport(output, reportData(snapshot, audit(snapshot), "scan"));
  return { snapshot: relativeArtifact(context.root, snapshotPath), report: relativeArtifact(context.root, output), ...summary(snapshot) };
}

export function diffSummary(comparison: DiffResult): Record<string, unknown> {
  return { complete: comparison.complete, new: comparison.newIssues.length, ongoing: comparison.ongoingIssues.length, resolved: comparison.resolvedIssues.length, unchanged: comparison.unchangedIssues.length, budgetExceeded: comparison.budgetExceeded };
}
