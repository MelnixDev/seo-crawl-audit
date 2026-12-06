import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ENGINE_VERSION, scanGeo } from "@seo-crawl-audit/core";
import { workspaceRoot } from "./paths.js";
import { toolError, toolResult } from "./result.js";
import { checkTool, compareTool, historyTool, issuesTool, planTool, reportTool, rulesTool, scanTool, verifyTitlesTool } from "./tools.js";

const common = {
  url: z.string().url().optional().describe("HTTP(S) site URL; may come from config"),
  config: z.string().optional().describe("Relative config path inside the workspace"),
  maxPages: z.number().int().positive().max(50000).optional(),
  concurrency: z.number().int().positive().max(20).optional(),
  delay: z.number().int().nonnegative().max(60000).optional(),
  timeout: z.number().int().positive().max(120000).optional(),
  sitemap: z.string().optional(),
  includeQuery: z.boolean().optional(),
  trailingSlash: z.enum(["preserve", "strip"]).optional(),
  respectRobots: z.boolean().optional(),
  headersEnv: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/).optional().describe("Name of a server-configured request header profile bound to the target origin in SEO_AUDIT_MCP_HEADER_ORIGINS"),
};
const retry = {
  retryFrom: z.union([z.string(), z.array(z.string()).min(1).max(1000)]).optional().describe("Local source snapshot(s): recheck only their HTTP/network failures without link or sitemap discovery"),
  retryStatuses: z.array(z.number().int().min(400).max(599)).min(1).optional().describe("Only these previous HTTP statuses, e.g. [503]; default is all HTTP errors"),
  retryNetworkErrors: z.boolean().optional().describe("Include previous network failures; default true only when no status filter is supplied"),
};

function register<T extends z.ZodRawShape>(server: McpServer, name: string, title: string, description: string, shape: T, handler: (input: z.infer<z.ZodObject<T>>, signal: AbortSignal) => Promise<Record<string, unknown>>) {
  const writesArtifacts = ["seo_audit_scan", "seo_audit_check", "seo_audit_compare", "seo_audit_report", "seo_audit_verify_titles"].includes(name);
  server.registerTool(name, { title, description, inputSchema: z.object(shape), annotations: { readOnlyHint: !writesArtifacts, idempotentHint: name !== "seo_audit_verify_titles" } }, async (input, ctx) => {
    try { return toolResult(await handler(input, ctx.mcpReq.signal)); } catch (error) { return toolError(error); }
  });
}

export function createServer(root = workspaceRoot()): McpServer {
  const bound = process.env.SEO_AUDIT_MCP_REQUIRE_WORKSPACE === "1" ? { workspace: z.literal(root).describe("Absolute workspace for this call. Must match the current user project and this server binding.") } : {};
  const scopedCommon = { ...common, ...bound };
  const server = new McpServer({ name: "seo-crawl-audit", version: ENGINE_VERSION }, { instructions: `Bound workspace: ${root}. Artifact paths are relative to this directory. Check this binding matches the user project before calling any tools. Local-first SEO audit server. Plan before crawling, keep scans within the workspace, respect robots.txt, inspect issues with pagination, and cite report artifact paths. Do not expose secrets from environment variables.` });
  const context = (signal: AbortSignal) => ({ root, signal });
  register(server, "seo_audit_geo", "Check GEO readiness", "Opt-in checks for 1–100 explicit same-origin URLs: per-bot robots policy, HTTP/challenge, canonical/snippet directives, content attribution and structured-data signals. Optional llms files are recommendations, never requirements. Does not verify real bots or AI visibility.", { ...bound, urls: z.array(z.string().url()).min(1).max(100), checkAiFiles: z.boolean().optional(), timeout: z.number().int().positive().max(120000).optional() }, async (input, signal) => ({ report: await scanGeo(input.urls, { signal, ...(input.timeout === undefined ? {} : { timeout: input.timeout }), ...(input.checkAiFiles === undefined ? {} : { checkAiFiles: input.checkAiFiles }) }) }));
  register(server, "seo_audit_plan", "Plan SEO crawl", "Discover robots.txt and sitemap metadata, or plan selected failures from retryFrom, without fetching HTML pages.", { ...scopedCommon, ...retry }, (input, signal) => planTool(context(signal), input));
  register(server, "seo_audit_scan", "Run SEO scan", "Scan a site locally and save a SnapshotV2 plus an HTML report. Defaults to 100 pages and a resumable checkpoint. Every scan above 5,000 pages requires a parameter-bound confirmation.", { ...scopedCommon, ...retry, fullSitemap: z.boolean().optional(), confirmLargeScan: z.boolean().optional(), confirmationId: z.string().optional(), output: z.string().optional(), report: z.string().optional(), checkpoint: z.string().optional(), resume: z.boolean().optional() }, (input, signal) => scanTool(context(signal), input));
  register(server, "seo_audit_check", "Check SEO regressions", "Scan against a saved baseline and return new, ongoing, resolved, and unchanged issue counts. Every check above 5,000 pages requires a parameter-bound confirmation.", { ...scopedCommon, confirmLargeScan: z.boolean().optional(), confirmationId: z.string().optional(), baseline: z.string().optional(), output: z.string().optional(), report: z.string().optional(), checkpoint: z.string().optional(), resume: z.boolean().optional() }, (input, signal) => checkTool(context(signal), input));
  register(server, "seo_audit_verify_titles", "Verify expected HTML titles", "Verify every URL in a workspace-local JSON title manifest and save a report with mismatches and unverified URLs. No sitemap or link discovery. Requests above 5,000 URLs require a manifest-bound confirmation.", {
    ...bound, manifest: z.string().min(1), output: z.string().optional(), config: common.config,
    concurrency: common.concurrency, delay: common.delay, timeout: common.timeout, respectRobots: common.respectRobots,
    headersEnv: common.headersEnv, confirmLargeScan: z.boolean().optional(), confirmationId: z.string().optional(),
  }, (input, signal) => verifyTitlesTool(context(signal), input));
  register(server, "seo_audit_compare", "Compare snapshots", "Compare two local SnapshotV2 files without network access and optionally render a regression report.", { ...bound, production: z.string().optional(), preview: z.string().optional(), report: z.string().optional() }, (input, signal) => compareTool(context(signal), input));
  register(server, "seo_audit_issues", "List SEO issues", "Read a local snapshot or comparison and return filtered, paginated issues.", { ...bound, snapshot: z.string().optional(), baseline: z.string().optional(), query: z.string().optional(), severity: z.enum(["error", "warning", "info"]).optional(), rule: z.string().optional(), owner: z.enum(["seo", "content", "developer"]).optional(), lifecycle: z.enum(["new", "ongoing", "resolved", "unchanged"]).optional(), offset: z.number().int().nonnegative().optional(), limit: z.number().int().positive().max(100).optional() }, (input, signal) => issuesTool(context(signal), input));
  register(server, "seo_audit_history", "Summarize local scan trends", "Read at most 100 saved runs and return compact issue trends without crawling or exposing local paths.", { ...bound, url: z.string().url().optional(), historyDir: z.string().optional(), limit: z.union([z.literal(20), z.literal(50), z.literal(100)]).optional(), ruleId: z.string().optional(), template: z.string().optional() }, (input, signal) => historyTool(context(signal), input));
  register(server, "seo_audit_report", "Render SEO report", "Render a clean HTML report from a local SnapshotV2 without network access.", { ...bound, snapshot: z.string().optional(), output: z.string().optional() }, (input, signal) => reportTool(context(signal), input));
  server.registerTool("seo_audit_rules", { title: "List SEO rules", description: "List built-in rules, severities, owners, and documentation links.", annotations: { readOnlyHint: true, idempotentHint: true } }, async () => {
    try { return toolResult(await rulesTool()); } catch (error) { return toolError(error); }
  });
  return server;
}
