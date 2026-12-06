import test from "node:test";
import assert from "node:assert/strict";
import { access, mkdtemp, readFile, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, win32 } from "node:path";
import { spawn } from "node:child_process";
import {
  checkTool,
  compareTool,
  historyTool,
  issuesTool,
  planTool,
  reportTool,
  rulesTool,
  scanTool,
} from "../packages/mcp/dist/tools.js";
import { toolError, toolResult } from "../packages/mcp/dist/result.js";
import { assertRealWorkspacePath, workspacePath, insideWorkspace } from "../packages/mcp/dist/paths.js";
import { authenticatedCheckpointPath, headersFromEnvironment } from "../packages/mcp/dist/request-headers.js";
import { migrateSnapshot } from "../packages/core/dist/index.js";
import { writeHistorySnapshot, writeSnapshot } from "../packages/core/dist/node.js";

const headerOriginsEnv = "SEO_AUDIT_MCP_HEADER_ORIGINS";

test("MCP history tool returns compact local trends without absolute paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-mcp-history-"));
  const snapshot = migrateSnapshot({ schemaVersion: 1, generatedAt: "2026-01-01T00:00:00.000Z", startUrl: "https://example.com/", pages: [{ url: "https://example.com/", status: 200 }] });
  await writeHistorySnapshot(join(root, ".seo-audit/history"), snapshot);
  const result = await historyTool({ root, fetch: () => { throw new Error("history must not fetch"); } }, { url: "https://example.com/", limit: 20 });
  assert.equal(result.trendSummary.schemaVersion, 1);
  assert.equal(result.trendSummary.points.length, 1);
  assert.ok(!JSON.stringify(result).includes(root));
});

function siteFetch({ noindex = false, h1 = true } = {}) {
  return async (input) => {
    const url = String(input);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    if (url.endsWith("/")) {
      return new Response(`<!doctype html><html lang="en"><head><title>Example home page</title><meta name="description" content="A useful example description long enough for the audit fixture to accept."><link rel="canonical" href="https://example.com/">${noindex ? '<meta name="robots" content="noindex">' : ""}</head><body>${h1 ? "<h1>Example</h1>" : ""}<p>${"Useful content ".repeat(30)}</p></body></html>`, { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response("not found", { status: 404 });
  };
}

test("MCP results keep JSON in text for clients without structured-content support", () => {
  const success = toolResult({ mode: "links", candidateCount: null });
  assert.equal(success.structuredContent, undefined);
  assert.deepEqual(JSON.parse(success.content[0].text), { mode: "links", candidateCount: null });

  const failure = toolError(new Error("example failure"));
  assert.equal(failure.structuredContent, undefined);
  assert.deepEqual(JSON.parse(failure.content[0].text), { error: "example failure" });
});

test("MCP tools plan, scan, inspect, compare, and render local artifacts", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-"));
  const context = { root, fetch: siteFetch() };
  const config = { url: "https://example.com/", sitemap: "none", maxPages: 1, delay: 0 };

  const planned = await planTool(context, config);
  assert.equal(planned.mode, "links");
  assert.equal(planned.candidateCount, null);

  const scanned = await scanTool(context, { ...config, output: "baseline.json", report: "baseline.html" });
  assert.equal(scanned.pages, 1);
  assert.equal(scanned.partial, false);
  await access(join(root, "baseline.json"));
  await access(join(root, "baseline.html"));

  const listed = await issuesTool(context, { snapshot: "baseline.json", severity: "info", limit: 1 });
  assert.equal(listed.limit, 1);
  assert.equal(Array.isArray(listed.issues), true);

  const checked = await checkTool({ root, fetch: siteFetch({ noindex: true, h1: false }) }, {
    ...config,
    baseline: "baseline.json",
    output: "current.json",
    report: "check.html",
  });
  assert.equal(checked.complete, true);
  assert.ok(checked.lifecycle.new > 0);

  const compared = await compareTool(context, { production: "baseline.json", preview: "current.json", report: "compare.html" });
  assert.equal(compared.complete, true);
  assert.ok(compared.new > 0);
  assert.equal(compared.comparisonSummary.schemaVersion, 1);
  assert.equal(compared.comparisonSummary.from.siteUrl, "https://example.com/");

  const lifecycle = await issuesTool(context, { snapshot: "current.json", baseline: "baseline.json", lifecycle: "new", limit: 100 });
  assert.equal(lifecycle.total, new Set(lifecycle.issues.map((issue) => issue.fingerprint)).size);
  assert.equal(lifecycle.issues.every((issue) => issue.lifecycle === "new"), true);

  const rendered = await reportTool(context, { snapshot: "current.json", output: "reports/fresh-report.html" });
  assert.equal(rendered.report, join("reports", "fresh-report.html"));
  assert.match(await readFile(join(root, "reports/fresh-report.html"), "utf8"), /SEO baseline audit/);

  const rules = await rulesTool();
  assert.ok(rules.rules.length >= 40);
  assert.match(rules.rules[0].documentationUrl, /docs\/rules\.md#/);
});

test("MCP full sitemap scans require confirmation above 5,000 pages", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-full-"));
  let pageRequests = 0;
  const sitemap = `<?xml version="1.0"?><urlset>${Array.from({ length: 5_001 }, (_, index) => `<url><loc>https://example.com/page-${index}</loc></url>`).join("")}</urlset>`;
  const fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nSitemap: https://example.com/sitemap.xml\n", { status: 200 });
    if (url.endsWith("/sitemap.xml")) return new Response(sitemap, { status: 200, headers: { "content-type": "application/xml" } });
    pageRequests += 1;
    return new Response("<!doctype html><title>Page</title><h1>Page</h1>", { status: 200, headers: { "content-type": "text/html" } });
  };
  const result = await scanTool({ root, fetch }, { url: "https://example.com/", fullSitemap: true, delay: 0 });
  assert.equal(result.status, "confirmation-required");
  assert.equal(result.requiresConfirmation, true);
  assert.equal(result.candidateCount, 5_002);
  assert.match(result.confirmationId, /^[a-f0-9]{24}$/);
  assert.equal(pageRequests, 0);
});

test("MCP custom large scans require parameter-bound confirmation", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-custom-large-"));
  let pageRequests = 0;
  const fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    pageRequests += 1;
    return new Response("<!doctype html><title>Page</title><h1>Page</h1>", { status: 200, headers: { "content-type": "text/html" } });
  };
  const initial = await scanTool({ root, fetch }, { url: "https://example.com/", sitemap: "none", maxPages: 6_000, delay: 0 });
  assert.equal(initial.status, "confirmation-required");
  assert.equal(pageRequests, 0);
  const changed = await scanTool({ root, fetch }, { url: "https://example.com/", sitemap: "none", maxPages: 6_001, delay: 0, confirmLargeScan: true, confirmationId: initial.confirmationId });
  assert.equal(changed.status, "confirmation-required");
  assert.notEqual(changed.confirmationId, initial.confirmationId);
  assert.equal(pageRequests, 0);
});

test("MCP large regression checks require parameter-bound confirmation", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-check-large-"));
  let pageRequests = 0;
  const fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /\n", { status: 200 });
    pageRequests += 1;
    return new Response("<!doctype html><title>Page</title><h1>Page</h1>", { status: 200, headers: { "content-type": "text/html" } });
  };
  await scanTool({ root, fetch }, { url: "https://example.com/", sitemap: "none", maxPages: 1, delay: 0, output: "baseline.json" });
  pageRequests = 0;

  const preflight = await checkTool({ root, fetch }, { baseline: "baseline.json", sitemap: "none", maxPages: 6_000, delay: 0 });
  assert.equal(preflight.status, "confirmation-required");
  assert.equal(preflight.requiresConfirmation, true);
  assert.equal(preflight.requestedPages, 6_000);
  assert.equal(preflight.estimateAssumptionMs, 250);
  assert.match(preflight.message, /seo_audit_check/);
  assert.equal(pageRequests, 0);

  const changed = await checkTool({ root, fetch }, { baseline: "baseline.json", sitemap: "none", maxPages: 6_001, delay: 0, confirmLargeScan: true, confirmationId: preflight.confirmationId });
  assert.equal(changed.status, "confirmation-required");
  assert.notEqual(changed.confirmationId, preflight.confirmationId);
  assert.equal(pageRequests, 0);
});

test("MCP full sitemap mode rejects link-only plans", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-links-"));
  await assert.rejects(
    scanTool({ root, fetch: siteFetch() }, { url: "https://example.com/", sitemap: "none", fullSitemap: true }),
    /requires a discovered sitemap/,
  );
});

test("MCP artifact paths cannot escape the workspace", () => {
  const root = resolve("project");
  assert.equal(workspacePath(root, join("reports", "audit.html"), "fallback"), join(root, "reports", "audit.html"));
  assert.throws(() => workspacePath(root, join("..", "secret"), "fallback"), /inside the workspace/);
  assert.throws(() => workspacePath(root, resolve("secret"), "fallback"), /relative/);
});

test("MCP artifact paths reject symlinks that leave the workspace", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-root-"));
  const outside = await mkdtemp(join(tmpdir(), "seo-audit-mcp-outside-"));
  await symlink(outside, join(root, "linked"), process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(assertRealWorkspacePath(root, join(root, "linked/report.html")), /symlink/);
  await assert.rejects(reportTool({ root }, { snapshot: "linked/input.json" }), /symlink/);
});

test("MCP validates the authenticated checkpoint path after namespacing", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-checkpoint-root-"));
  const outside = await mkdtemp(join(tmpdir(), "seo-audit-mcp-checkpoint-outside-"));
  const checkpoint = authenticatedCheckpointPath(join(root, "checkpoint.ndjson"), "SEO_AUDIT_MCP_HEADERS");
  await symlink(outside, checkpoint, process.platform === "win32" ? "junction" : "dir");
  process.env.SEO_AUDIT_MCP_HEADERS = "{}";
  process.env[headerOriginsEnv] = JSON.stringify({ SEO_AUDIT_MCP_HEADERS: "https://example.com" });
  try {
    await assert.rejects(scanTool({ root, fetch: siteFetch() }, {
      url: "https://example.com/",
      sitemap: "none",
      maxPages: 1,
      delay: 0,
      checkpoint: "checkpoint.ndjson",
      headersEnv: "SEO_AUDIT_MCP_HEADERS",
    }), /symlink/);
  } finally {
    delete process.env.SEO_AUDIT_MCP_HEADERS;
    delete process.env[headerOriginsEnv];
  }
});

test("MCP authenticated requests stay same-origin and never return secret values", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-auth-"));
  const secret = "mcp-private-value";
  const site = "https://example.com";
  const robotsProvider = "https://policy.example";
  process.env.SEO_AUDIT_MCP_TEST_HEADERS = JSON.stringify({ Authorization: `Bearer ${secret}`, "X-Preview-Key": secret });
  process.env[headerOriginsEnv] = JSON.stringify({ SEO_AUDIT_MCP_TEST_HEADERS: `${site}:443/` });
  const seen = [];
  const fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    seen.push({ origin: url.origin, redirect: init.redirect, authorization: headers.get("authorization"), key: headers.get("x-preview-key") });
    if (url.origin === site) return new Response(null, { status: 302, headers: { location: `${robotsProvider}/robots.txt` } });
    return new Response("User-agent: *\nAllow: /\n", { status: 200 });
  };
  try {
    const result = await planTool({ root, fetch }, { url: `${site}/`, sitemap: "none", headersEnv: "SEO_AUDIT_MCP_TEST_HEADERS" });
    assert.deepEqual(seen, [
      { origin: site, redirect: "manual", authorization: `Bearer ${secret}`, key: secret },
      { origin: robotsProvider, redirect: "manual", authorization: null, key: null },
    ]);
    assert.doesNotMatch(JSON.stringify(result), new RegExp(secret));
    assert.match(authenticatedCheckpointPath("/tmp/checkpoint.ndjson", "SEO_AUDIT_MCP_TEST_HEADERS"), /\.auth-[a-f0-9]{12}\.ndjson$/);
    assert.equal(headersFromEnvironment(undefined).Authorization, undefined);
  } finally {
    delete process.env.SEO_AUDIT_MCP_TEST_HEADERS;
    delete process.env[headerOriginsEnv];
  }
});

test("MCP rejects a credential profile on unauthorized origins before making requests", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-origin-"));
  const site = "https://preview.example:8443";
  const headersEnv = "SEO_AUDIT_MCP_TEST_HEADERS";
  const baseline = migrateSnapshot({ schemaVersion: 1, startUrl: `${site}/`, pages: [{ url: `${site}/`, status: 503 }] });
  await writeSnapshot(join(root, "baseline.json"), baseline);
  let requests = 0;
  const context = { root, fetch: async () => { requests += 1; return new Response(null, { status: 404 }); } };

  // An invalid credential value makes it observable if validation reads it too early.
  process.env[headersEnv] = "invalid credentials";
  process.env[headerOriginsEnv] = JSON.stringify({ [headersEnv]: site });
  try {
    for (const url of ["https://other.example:8443/", "https://preview.example/", "http://preview.example:8443/"]) {
      const input = { url, headersEnv };
      await assert.rejects(planTool(context, input), /target origin is not allowed/);
      await assert.rejects(scanTool(context, input), /target origin is not allowed/);
      await assert.rejects(checkTool(context, { ...input, baseline: "baseline.json" }), /target origin is not allowed/);
      await assert.rejects(scanTool(context, { ...input, retryFrom: "baseline.json" }), /target origin is not allowed/);
    }
    assert.equal(requests, 0);
  } finally {
    delete process.env[headersEnv];
    delete process.env[headerOriginsEnv];
  }
});

test("MCP requires an explicit origin mapping for authenticated requests", async () => {
  const root = await mkdtemp(join(tmpdir(), "seo-audit-mcp-mapping-"));
  const headersEnv = "SEO_AUDIT_MCP_TEST_HEADERS";
  const site = "https://preview.example";
  let requests = 0;
  const context = {
    root,
    fetch: async () => { requests += 1; return new Response("User-agent: *\nAllow: /\n"); },
  };
  const input = { url: `${site}/`, sitemap: "none", headersEnv };
  process.env[headersEnv] = "invalid credentials";
  try {
    delete process.env[headerOriginsEnv];
    await assert.rejects(planTool(context, input), /no allowed origin configured/);
    process.env[headerOriginsEnv] = JSON.stringify({ OTHER_PROFILE: site });
    await assert.rejects(planTool(context, input), /no allowed origin configured/);
    for (const value of [
      "{invalid JSON",
      "[]",
      JSON.stringify({ [headersEnv]: 42 }),
      JSON.stringify({ [headersEnv]: `${site}/path` }),
      JSON.stringify({ [headersEnv]: `${site}/?q=1` }),
      JSON.stringify({ [headersEnv]: "file:///tmp/site" }),
    ]) {
      process.env[headerOriginsEnv] = value;
      await assert.rejects(planTool(context, input), /must contain a JSON object mapping header variables/);
    }
    assert.equal(requests, 0);
    assert.equal((await planTool(context, { url: input.url, sitemap: input.sitemap })).mode, "links");
    assert.equal(requests, 1);
  } finally {
    delete process.env[headersEnv];
    delete process.env[headerOriginsEnv];
  }
});

test("MCP header validation never includes rejected secret values", () => {
  const secret = "private-value\ninvalid";
  process.env.SEO_AUDIT_MCP_INVALID_HEADERS = JSON.stringify({ Authorization: secret });
  try {
    assert.throws(
      () => headersFromEnvironment("SEO_AUDIT_MCP_INVALID_HEADERS"),
      (error) => error instanceof Error && /Authorization/.test(error.message) && !error.message.includes(secret),
    );
  } finally {
    delete process.env.SEO_AUDIT_MCP_INVALID_HEADERS;
  }
});

test("bundled stdio server negotiates MCP and advertises the complete tool set", async () => {
  const child = spawn(process.execPath, [join(process.cwd(), "packages/cli/bin/seo-audit.js"), "mcp"], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  child.stdin.end([
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
    { jsonrpc: "2.0", method: "notifications/initialized", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
  ].map((message) => JSON.stringify(message)).join("\n") + "\n");
  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  assert.equal(exitCode, 0, stderr);
  assert.match(stderr, /^\[seo-crawl-audit:mcp\] MCP server 0\.21\.0 is running on stdio\. Waiting for client requests; press Ctrl\+C to stop\.\n$/);
  const responses = stdout.trim().split("\n").map(JSON.parse);
  assert.equal(responses[0].result.serverInfo.version, "0.21.0");
  assert.deepEqual(responses[1].result.tools.map((tool) => tool.name).sort(), [
    "seo_audit_check",
    "seo_audit_compare",
    "seo_audit_geo",
    "seo_audit_history",
    "seo_audit_issues",
    "seo_audit_plan",
    "seo_audit_report",
    "seo_audit_rules",
    "seo_audit_scan",
    "seo_audit_verify_titles",
  ]);
});

test("repository development entrypoint starts the MCP server", async () => {
  const child = spawn(process.execPath, [join(process.cwd(), "bin/seo-audit.js"), "mcp"], {
    cwd: process.cwd(),
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  child.stdin.end();
  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  assert.equal(exitCode, 0, stderr);
  assert.equal(stdout, "");
  assert.match(stderr, /MCP server 0\.21\.0 is running on stdio/);
});

// Exercise Windows path semantics without touching a network share or requiring Windows.
test("MCP workspace paths reject Windows UNC, device, cross-volume and drive-relative escapes", () => {
  const root = String.raw`C:\audits\workspace`;
  for (const requested of [String.raw`\\server\share\outside.html`, String.raw`\\?\C:\outside.html`, String.raw`D:\outside.html`, String.raw`D:outside.html`, String.raw`\outside.html`, String.raw`..\outside.html`]) {
    assert.throws(() => workspacePath(root, requested, "report.html", win32), /relative|inside/);
  }
  assert.equal(workspacePath(root, String.raw`reports\audit.html`, "report.html", win32), String.raw`C:\audits\workspace\reports\audit.html`);
  assert.equal(insideWorkspace(root, String.raw`\\server\share\outside.html`, win32), false);
  assert.equal(insideWorkspace(root, String.raw`D:\outside.html`, win32), false);
  assert.equal(insideWorkspace(root, String.raw`C:\audits\workspace-other\outside.html`, win32), false);
  assert.equal(insideWorkspace(root, String.raw`C:\audits\workspace\reports\audit.html`, win32), true);
  assert.throws(() => workspacePath(resolve("workspace"), String.raw`\\server\share\outside.html`, "report.html"), /relative/);
});
