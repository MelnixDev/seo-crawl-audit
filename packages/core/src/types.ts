import type { ComparisonSummaryV1 } from "./local-comparison.js";

export type TrailingSlashPolicy = "preserve" | "strip";
export type Severity = "error" | "warning" | "info";
export type IssueScope = "page" | "site";
export type IssueOwner = "seo" | "content" | "developer";

export type ScanConfigInput = Partial<ScanConfigV1> & Pick<ScanConfigV1, "url">;
export type EngineLogger = Pick<Console, "debug" | "info" | "warn" | "error">;

export interface ScanConfigV1 {
  schemaVersion: 1;
  url: string;
  sitemap: "auto" | "none" | string;
  maxPages: number;
  concurrency: number;
  delay: number;
  timeout: number;
  respectRobots: boolean;
  includeQuery: boolean;
  trailingSlash: TrailingSlashPolicy;
  maxRedirects: number;
  maxResponseBytes: number;
  enabledRules: string[] | null;
  structuredData?: { faq?: boolean; required?: Record<string, string[]> } | undefined;
  languages?: { routes?: Record<string, Record<string, string>>; overrides?: Record<string, string | null>; hreflang?: boolean } | undefined;
  severityOverrides: Record<string, Severity>;
  suppressions: Suppression[];
  regressionBudgets: Record<string, number>;
  report: ReportBranding;
}

export interface Suppression {
  rule: string;
  urlPattern: string;
  reason: string;
  expiresAt?: string;
}

export interface ReportBranding {
  agencyName?: string;
  logo?: string;
  primaryColor?: string;
}

export interface ReportData {
  retry?: RetrySelection;
  mode?: "scan" | "check";
  startUrl?: string;
  generatedAt?: string;
  pages?: Array<{ url: string }>;
  /** Optional previous-run URLs for stable local comparison template inference; not embedded in HTML. */
  previousPages?: Array<{ url: string }>;
  /** Optional full page details used by the local Page Explorer. */
  pageDetails?: PageSnapshot[];
  issues?: Partial<Issue>[];
  newIssues?: Partial<Issue>[];
  ongoingIssues?: Partial<Issue>[];
  resolvedIssues?: Partial<Issue>[];
  unchangedIssues?: Partial<Issue>[];
  partial?: boolean;
  complete?: boolean;
  targetPages?: number | null;
  engineVersion?: string;
  ruleSetVersion?: string;
  branding?: ReportBranding;
  comparison?: {
    kind: "preview";
    productionUrl: string;
    previewUrl: string;
  } | {
    kind: "local";
    summary: ComparisonSummaryV1;
  };
  history?: HistorySeries;
  siteMetrics?: SiteMetrics;
}

export interface SiteMetric {
  id: string;
  label: { en: string; uk: string };
  value: number | string | null;
  unit: "count" | "bytes" | "milliseconds" | "date" | "text";
  source: { id: string; label: string; url?: string };
  observedAt: string;
  confidence: "high" | "medium" | "low";
  status: "available" | "estimate" | "unavailable" | "not-connected" | "error";
  /** True when a persisted external observation has exceeded its freshness window. */
  stale?: boolean;
  detail?: { en: string; uk: string };
}

export interface SiteMetrics {
  schemaVersion: 1;
  siteUrl: string;
  observedAt: string;
  metrics: SiteMetric[];
}

/** Versioned local persistence envelope for external site metrics. */
export interface SiteMetricsStateV1 {
  schemaVersion: 1;
  siteUrl: string;
  updatedAt: string;
  metrics: SiteMetric[];
}

export interface SiteMetricProviderContext {
  snapshot: SnapshotV2;
  fetch: typeof globalThis.fetch;
  signal?: AbortSignal;
}

export interface SiteMetricProvider {
  readonly id: string;
  collect(context: SiteMetricProviderContext): Promise<SiteMetric[]>;
}

export interface CollectSiteMetricsOptions {
  providers?: readonly SiteMetricProvider[];
  fetch?: typeof globalThis.fetch;
  signal?: AbortSignal;
}

export interface ReportOptions {
  branding?: ReportBranding;
}

export interface PageSnapshot {
  url: string;
  /** Observed final URL, preserving path and query regardless of traversal policy. */
  finalUrl: string | null;
  status: number | null;
  contentType: string | null;
  blockedByRobots: boolean;
  error: string | null;
  title: string | null;
  titleCount?: number;
  description: string | null;
  canonical: string | null;
  canonicalRaw: string | null;
  robots: string | null;
  xRobotsTag: string | null;
  lang: string | null;
  h1Count: number;
  openGraph: { title: string | null; description: string | null; image: string | null };
  twitter: { card: string | null; title: string | null; description: string | null; image: string | null };
  hreflang: Array<{ lang: string; url: string | null }>;
  jsonLd: Array<{ valid: boolean; value?: unknown; error?: string }>;
  images: Array<{ src: string | null; alt: string | null }>;
  links: string[];
  internalLinks: string[];
  externalLinks: string[];
  wordCount: number;
  contentHash: string | null;
  depth: number;
  redirectChain: Array<{ url: string; status: number; location: string | null }>;
  responseBytes: number;
}

export interface RobotsState {
  url: string;
  status: number | null;
  sha256: string | null;
  error: string | null;
  denyAll?: boolean;
}

export interface SitemapState {
  url: string;
  urls: string[];
  sitemapCount: number;
  truncated: boolean;
  error?: string | null;
}

export interface LinkGraphSummary {
  internalEdges: number;
  externalEdges: number;
  orphanUrls: string[];
  brokenInternalUrls: string[];
}

export interface CrawlStatistics {
  requested: number;
  completed: number;
  succeeded: number;
  failed: number;
  blockedByRobots: number;
  redirected: number;
  durationMs: number;
  truncated: boolean;
  partial: boolean;
}

export interface SnapshotV2 {
  retry?: RetrySelection;
  schemaVersion: 2;
  /** Absent in historical snapshots whose observed URL paths may have been stripped. */
  urlObservationVersion?: 1 | undefined;
  engineVersion: string;
  ruleSetVersion: string;
  generatedAt: string;
  siteUrl: string;
  configurationHash: string;
  config: ScanConfigV1;
  robots: RobotsState;
  sitemap: SitemapState | null;
  pages: PageSnapshot[];
  linkGraph: LinkGraphSummary;
  statistics: CrawlStatistics;
  partial: boolean;
  /** Compatibility view used by the pre-0.2 CLI. */
  source: {
    startUrl: string;
    maxPages: number;
    requestDelay: number;
    includeQuery: boolean;
    trailingSlash?: TrailingSlashPolicy;
    respectRobots: boolean;
    sitemap: string | null;
  };
  truncated: boolean;
}

export interface Issue {
  fingerprint: string;
  ruleId: string;
  /** Compatibility alias for ruleId. */
  rule: string;
  severity: Severity;
  scope: IssueScope;
  url: string;
  message: string;
  evidence: Record<string, unknown>;
  owner: IssueOwner;
  remediation: string;
  documentationUrl: string;
  before?: unknown;
  after?: unknown;
  lifecycle?: "new" | "ongoing" | "resolved" | "unchanged";
  suppressed?: { reason: string; expiresAt?: string };
}

export interface IssueTemplateGroup {
  origin: string;
  template: string;
  issueCount: number;
  affectedPages: number;
  severities: Record<Severity, number>;
  rules: Record<string, number>;
  owners: Record<string, number>;
  urls: string[];
  representativeUrls: string[];
}

export interface HistoryPoint {
  generatedAt: string;
  siteUrl: string;
  pages: number;
  affectedPages: number;
  errors: number;
  warnings: number;
  info: number;
  newIssues: number;
  resolvedIssues: number;
  sitemapUrls: number;
  maxDepth: number;
  partial: boolean;
}

export interface HistorySeries {
  siteUrl: string;
  points: HistoryPoint[];
}

export interface HistorySnapshotRecord {
  path: string;
  snapshot: SnapshotV2;
}

export interface DiffResult {
  complete: boolean;
  newIssues: Issue[];
  ongoingIssues: Issue[];
  resolvedIssues: Issue[];
  unchangedIssues: Issue[];
  issues: Issue[];
  budgetExceeded: Array<{ budget: string; allowed: number; actual: number }>;
}

export interface CheckpointIdentity {
  retrySelectionHash?: string;
  schemaVersion: 2;
  pageSchemaVersion: 1 | 2;
  siteUrl: string;
  sitemapUrl: string | null;
  includeQuery: boolean;
  trailingSlash?: TrailingSlashPolicy;
  respectRobots: boolean;
  timeout: number;
  maxRedirects: number;
  maxResponseBytes: number;
  userAgent: string;
  rendererId?: string;
}

export interface PageRenderRequest {
  url: string;
  timeout: number;
  maxResponseBytes: number;
  userAgent: string;
  signal?: AbortSignal;
}

export interface PageRenderResult {
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  html: string;
  responseBytes: number;
  redirectChain: Array<{ url: string; status: number; location: string | null }>;
}

export interface PageRenderer {
  readonly id: string;
  render(request: PageRenderRequest): Promise<PageRenderResult>;
  close?(): Promise<void>;
}

export interface CheckpointState {
  identity: CheckpointIdentity;
  pages: PageSnapshot[];
}

export interface CheckpointStore {
  load(identity: CheckpointIdentity): Promise<CheckpointState | null>;
  append(identity: CheckpointIdentity, page: PageSnapshot): Promise<void>;
  clear(identity: CheckpointIdentity): Promise<void>;
  flush?(): Promise<void>;
}

export interface StorageAdapter {
  loadCheckpoint?(key: string): Promise<unknown | null>;
  saveCheckpoint?(key: string, value: unknown): Promise<void>;
  removeCheckpoint?(key: string): Promise<void>;
}

export type ScanEvent =
  | { type: "plan-start"; url: string }
  | { type: "robots"; robots: RobotsState }
  | { type: "sitemap"; sitemap: SitemapState | null; candidateCount: number | null }
  | { type: "scan-start"; url: string; total: number }
  | { type: "resume"; completed: number; total: number }
  | { type: "page"; page: PageSnapshot; completed: number; total: number }
  | { type: "retry"; url: string; attempt: number; delayMs: number }
  | { type: "checkpoint"; page: PageSnapshot; completed: number; total: number }
  | { type: "progress"; page: PageSnapshot; completed: number; total: number }
  | { type: "complete"; completed: number; total: number; partial?: false }
  | { type: "cancelled"; completed: number; total: number; partial: true };

export interface PlanScanOptions {
  signal?: AbortSignal | undefined;
  fetch?: typeof globalThis.fetch | undefined;
  logger?: EngineLogger | undefined;
  onEvent?: ((event: ScanEvent) => void | Promise<void>) | undefined;
}

export interface RetrySelection {
  sourcePages: number;
  sourceSnapshots: number;
  statuses: number[] | null;
  networkErrors: boolean;
  urls: string[];
}

export interface ScanPlan {
  retry?: RetrySelection;
  planVersion: 1;
  config: ScanConfigV1;
  startUrl: string;
  origin: string;
  userAgent: string;
  robots: RobotsState & { body: string; denyAll: boolean; rules: Array<{ type: "allow" | "disallow"; path: string }> };
  sitemap: SitemapState | null;
  candidateUrls: string[];
  candidateCount: number | null;
  mode: "sitemap" | "links" | "retry";
}

export interface ScanOptions extends PlanScanOptions {
  /** Internal bounded frontier used for targeted retries; links cannot expand it. */
  targetUrls?: string[];
  renderer?: PageRenderer | undefined;
  storage?: StorageAdapter | undefined;
  checkpointStore?: CheckpointStore | undefined;
  resume?: boolean | undefined;
  limit?: number | undefined;
  retainCheckpoint?: boolean | undefined;
  onProgress?: ((completed: number, total: number) => void) | undefined;
  cachedPages?: PageSnapshot[] | undefined;
  onBatch?: ((pages: PageSnapshot[]) => void | Promise<void>) | undefined;
}

export interface ScanResult {
  snapshot: SnapshotV2;
  startUrl: string;
  pages: PageSnapshot[];
  robots: RobotsState & { rules?: unknown[]; body?: string };
  sitemap: SitemapState | null;
  truncated: boolean;
  partial?: boolean;
  durationMs?: number;
  /** Compatibility view; resolved scan settings live in snapshot.config. */
  options: object;
}
