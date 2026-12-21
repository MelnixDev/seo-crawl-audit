import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execute = promisify(execFile);
const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const temporaryRoot = await mkdtemp(join(tmpdir(), "seo-crawl-audit-packages-"));
const cachePath = join(temporaryRoot, "npm-cache");

async function run(command, args, cwd = projectRoot) {
  return execute(command, args, {
    cwd,
    env: { ...process.env, npm_config_cache: cachePath },
    maxBuffer: 10 * 1024 * 1024,
  });
}

async function pack(workspace) {
  const { stdout } = await run("npm", ["pack", "--workspace", workspace, "--json", "--pack-destination", temporaryRoot]);
  const [metadata] = JSON.parse(stdout);
  assert.ok(metadata, `npm pack did not return metadata for ${workspace}`);
  return { metadata, path: join(temporaryRoot, metadata.filename) };
}

try {
  const core = await pack("@seo-crawl-audit/core");
  const cli = await pack("seo-crawl-audit");
  const renderer = await pack("@seo-crawl-audit/renderer-playwright");
  const corePaths = core.metadata.files.map((file) => file.path);
  assert.equal(corePaths.some((path) => path.endsWith(".tsbuildinfo")), false);
  assert.equal(corePaths.some((path) => path.endsWith(".d.ts.map")), false);
  assert.equal(corePaths.includes("dist/index.d.ts"), true);
  assert.equal(corePaths.includes("dist/node.d.ts"), true);
  const cliBundle = cli.metadata.files.find((file) => file.path === "bundle/cli.js");
  const serverBundle = cli.metadata.files.find((file) => file.path === "bundle/server.js");
  const comparisonWorkerBundle = cli.metadata.files.find((file) => file.path === "bundle/comparison-worker.js");
  const trendWorkerBundle = cli.metadata.files.find((file) => file.path === "bundle/trend-worker.js");
  const mcpBundle = cli.metadata.files.find((file) => file.path === "bundle/mcp.js");
  const cliPaths = cli.metadata.files.map((file) => file.path);
  const builtCli = await readFile(resolve(projectRoot, "packages/cli/bundle/cli.js"), "utf8");
  const builtServer = await readFile(resolve(projectRoot, "packages/cli/bundle/server.js"), "utf8");
  assert.ok(cliBundle && cliBundle.size <= 500 * 1024, `CLI bundle is ${cliBundle?.size ?? 0} bytes`);
  assert.ok(cliPaths.includes("bundle/parser.js"), "Shared parser missing from CLI package");
  for (const code of [builtCli,builtServer]) assert.match(code, /from"\.\/parser\.js"/);
  assert.ok(serverBundle, "Local UI server bundle is missing");
  assert.ok(comparisonWorkerBundle, "Local comparison worker bundle is missing");
  assert.ok(trendWorkerBundle, "Local trend worker bundle is missing");
  assert.ok(mcpBundle && mcpBundle.size <= 1.5 * 1024 * 1024, `MCP bundle is ${mcpBundle?.size ?? 0} bytes`);
  assert.equal(cliPaths.includes("bin/seo-audit-mcp.js"), true);
  assert.equal(cliPaths.includes("agent-skill/seo-crawl-audit/SKILL.md"), true);
  assert.equal(cliPaths.includes("agent-skill/seo-crawl-audit/agents/openai.yaml"), true);
  assert.equal(cliPaths.includes("agent-skill/seo-crawl-audit/assets/logo.png"), true);
  assert.doesNotMatch(builtCli, /@seo-crawl-audit\/renderer-playwright/);
  assert.doesNotMatch(builtServer, /@seo-crawl-audit\/renderer-playwright/);
  assert.match(builtCli, /npm install --save-dev playwright/);
  assert.match(builtServer, /npm install --save-dev playwright/);
  assert.ok((await stat(resolve(projectRoot, "packages/action/action-dist/index.cjs"))).size <= 1.2 * 1024 * 1024);

  await writeFile(join(temporaryRoot, "package.json"), `${JSON.stringify({
    private: true,
    type: "module",
    dependencies: {
      "@seo-crawl-audit/core": `file:${core.path}`,
      "seo-crawl-audit": `file:${cli.path}`,
      "@seo-crawl-audit/renderer-playwright": `file:${renderer.path}`,
    },
  }, null, 2)}\n`);
  await run("npm", ["install", "--ignore-scripts"], temporaryRoot);

  await writeFile(join(temporaryRoot, "smoke.mjs"), `
    import { audit, buildHistorySeries, collectSiteMetrics, createRdapDomainProvider, diff, getRuleDefinitions, groupIssuesByTemplate, migrateSnapshot, planScan, renderReport, scan } from "@seo-crawl-audit/core";
    import { calculateTrendSummary, createFileCheckpointStore, loadConfig, readHistorySnapshots, readSnapshot, writeHistorySnapshot, writeReport, writeSnapshot } from "@seo-crawl-audit/core/node";
    import { createPlaywrightRenderer } from "@seo-crawl-audit/renderer-playwright";
    for (const value of [audit, buildHistorySeries, collectSiteMetrics, createRdapDomainProvider, diff, getRuleDefinitions, groupIssuesByTemplate, migrateSnapshot, planScan, renderReport, scan, calculateTrendSummary, createFileCheckpointStore, loadConfig, readHistorySnapshots, readSnapshot, writeHistorySnapshot, writeReport, writeSnapshot, createPlaywrightRenderer]) {
      if (typeof value !== "function") throw new Error("packed export is not callable");
    }
  `);
  await run(process.execPath, [join(temporaryRoot, "smoke.mjs")], temporaryRoot);

  await writeFile(join(temporaryRoot, "smoke.ts"), `
    import { type ScanConfigInput, type ScanPlan, planScan, scan } from "@seo-crawl-audit/core";
    import { calculateTrendSummary, createFileCheckpointStore, type TrendSummaryV1 } from "@seo-crawl-audit/core/node";
    const input: ScanConfigInput = { url: "https://example.com/" };
    const planned: Promise<ScanPlan> = planScan(input);
    void planned.then((plan) => scan(plan, { checkpointStore: createFileCheckpointStore("checkpoint.ndjson") }));
    const trend: Promise<TrendSummaryV1> = calculateTrendSummary("history");
    void trend;
  `);
  await run(process.execPath, [
    resolve(projectRoot, "node_modules/typescript/bin/tsc"),
    "--noEmit",
    "--strict",
    "--target", "ES2022",
    "--module", "NodeNext",
    "--moduleResolution", "NodeNext",
    "--skipLibCheck",
    join(temporaryRoot, "smoke.ts"),
  ], temporaryRoot);

  const cliPackage = JSON.parse(await readFile(resolve(projectRoot, "packages/cli/package.json"), "utf8"));
  assert.equal(cliPackage.bin["seo-crawl-audit"], "bin/seo-audit.js");
  assert.equal(cliPackage.bin["seo-audit-mcp"], "bin/seo-audit-mcp.js");
  const { stdout: helpOutput } = await run(process.execPath, [
    join(temporaryRoot, "node_modules/seo-crawl-audit/bin/seo-audit.js"), "--help",
  ], temporaryRoot);
  assert.match(helpOutput, /seo-audit scan <url>/);
  const { stdout: projectOutput } = await run(process.execPath, [
    join(temporaryRoot, "node_modules/seo-crawl-audit/bin/seo-audit.js"),
    "init", "https://example.com/", "--directory", temporaryRoot, "--yes", "--json",
  ], temporaryRoot);
  assert.equal(JSON.parse(projectOutput).command, "init");
  const { stdout: initOutput } = await run(process.execPath, [
    join(temporaryRoot, "node_modules/seo-crawl-audit/bin/seo-audit.js"),
    "agent-init", "--platform", "codex", "--directory", temporaryRoot, "--json",
  ], temporaryRoot);
  assert.equal(JSON.parse(initOutput).command, "agent-init");
  const { stdout: versionOutput } = await run(process.execPath, [join(temporaryRoot, "node_modules/seo-crawl-audit/bin/seo-audit.js"), "--version"], temporaryRoot);
  assert.equal(versionOutput.trim(), cliPackage.version);
  const { stdout: npxVersionOutput } = await run("npx", ["--no-install", "seo-crawl-audit", "--version"], temporaryRoot);
  assert.equal(npxVersionOutput.trim(), cliPackage.version);
  // Exercise the frozen installed CLI, not only its argument-builder function.
  let fixtureOrigin;
  let htmlRequests = 0;
  const fixture = createServer((request, response) => {
    if (request.url === "/robots.txt") return response.end("User-agent: *\nAllow: /\n");
    if (request.url === "/sitemap.xml") {
      response.setHeader("content-type", "application/xml");
      return response.end("<urlset>" + ["/", "/one", "/two", "/three", "/four"].map((path) => `<url><loc>${fixtureOrigin}${path}</loc></url>`).join("") + "</urlset>");
    }
    htmlRequests += 1;
    response.setHeader("content-type", "text/html");
    response.end(`<title>Budget fixture ${request.url}</title><h1>Fixture</h1>`);
  });
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  fixtureOrigin = `http://127.0.0.1:${fixture.address().port}`;
  try {
    await writeFile(join(temporaryRoot, "budget.config.json"), JSON.stringify({ url: fixtureOrigin + "/", sitemap: fixtureOrigin + "/sitemap.xml", maxPages: 2, delay: 0, concurrency: 1 }));
    const { stdout } = await run(process.execPath, [join(temporaryRoot, "node_modules/seo-crawl-audit/bin/seo-audit.js"), "scan", fixtureOrigin + "/", "--config", "budget.config.json", "--output", "budget.snapshot.json", "--json", "--no-report", "--no-cache", "--no-history"], temporaryRoot);
    JSON.parse(stdout);
    const budget = JSON.parse(await readFile(join(temporaryRoot, "budget.snapshot.json"), "utf8"));
    assert.equal(budget.pages.length, 2);
    assert.equal(budget.config.maxPages, 2);
    assert.equal(htmlRequests, 2);
    assert.equal(budget.truncated, true);
  } finally { fixture.closeAllConnections(); await new Promise((resolve) => fixture.close(resolve)); }
  console.log(`Packed core root/node imports, TypeScript declarations, and CLI ${cliPackage.version} passed.`);
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
