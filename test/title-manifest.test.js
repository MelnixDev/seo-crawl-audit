import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTitleManifest, verifyTitleManifest } from "../packages/core/dist/index.js";
import { main } from "../packages/cli/dist/cli.js";
import { verifyTitlesTool } from "../packages/mcp/dist/tools.js";

const siteUrl = "https://example.test";

test("title verification checks the exact URL list and reports title and coverage failures separately", async () => {
  const manifest = parseTitleManifest({ siteUrl, pages: [
    { url: "/work/?page=2", expectedTitle: "Guide — Author | Example Site" },
    { url: "/other", expectedTitle: "Correct title" },
    { url: "/hidden", expectedTitle: "Hidden page" },
    { url: "/moved", expectedTitle: "Old URL" },
    { url: "/gone", expectedTitle: "Removed page" },
    { url: "/svg", expectedTitle: "Expected title" },
    { url: "/multiple", expectedTitle: "Expected title" },
  ] });
  const requested = [];
  const result = await verifyTitleManifest(manifest, {
    delay: 0,
    fetch: async input => {
      const url = new URL(input);
      requested.push(url.pathname + url.search);
      if (url.pathname === "/robots.txt") return new Response("User-agent: *\nDisallow: /hidden\n");
      if (url.pathname === "/gone") return new Response("missing", { status: 404 });
      if (url.pathname === "/moved") return new Response(null, { status: 301, headers: { location: "/other" } });
      if (url.pathname === "/svg") return new Response("<svg><title>Expected title</title></svg>", {
        headers: { "content-type": "text/html" },
      });
      if (url.pathname === "/multiple") return new Response("<title>Expected title</title><title>Second</title>", {
        headers: { "content-type": "text/html" },
      });
      const title = url.pathname === "/work/" ? " Guide  — Author | Example Site " : "Current title";
      return new Response(`<head><title>${title}</title></head><a href="/off-list">Ignore</a>`, {
        headers: { "content-type": "Text/HTML; charset=UTF-8" },
      });
    },
  });
  assert.equal(result.total, 7);
  assert.equal(result.checked, 4);
  assert.equal(result.matching, 1);
  assert.deepEqual(result.mismatches, [
    { url: siteUrl + "/other", expectedTitle: "Correct title", actualTitle: "Current title", reason: "title-mismatch" },
    { url: siteUrl + "/svg", expectedTitle: "Expected title", actualTitle: null, reason: "missing-title" },
    { url: siteUrl + "/multiple", expectedTitle: "Expected title", actualTitle: "Expected title", reason: "multiple-titles" },
  ]);
  assert.deepEqual(result.unverified.map(({ url, reason }) => [url, reason]), [
    [siteUrl + "/hidden", "robots-blocked"],
    [siteUrl + "/moved", "redirected"],
    [siteUrl + "/gone", "http-or-network-error"],
  ]);
  assert.ok(requested.includes("/work/?page=2"));
  assert.ok(!requested.includes("/off-list") && !requested.includes("/hidden"));
});

test("title manifests reject scope changes and duplicate URLs before fetching", () => {
  const first = { url: "/work", expectedTitle: "Title" };
  assert.throws(() => parseTitleManifest({
    siteUrl, pages: [first, { ...first, url: siteUrl + "/work" }],
  }), /duplicate/);
  assert.throws(() => parseTitleManifest({
    siteUrl, pages: [{ ...first, url: "//another.example/work" }],
  }), /share the site origin/);
  assert.throws(() => parseTitleManifest({
    siteUrl, pages: [{ ...first, expectedTitle: "  " }],
  }), /non-empty/);
});

test("verify-titles returns failure for a missing author and rejects a partial page limit", async context => {
  const directory = await mkdtemp(join(tmpdir(), "seo-title-manifest-test-"));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const file = join(directory, "manifest.json");
  await writeFile(file, JSON.stringify({ siteUrl, pages: [
    { url: "/book", expectedTitle: "Guide — Author | Example Site" },
    { url: "/film", expectedTitle: "Reference | Example Site" },
  ] }));
  const log = context.mock.method(console, "log", () => {});
  context.mock.method(console, "error", () => {});
  const fetch = context.mock.method(globalThis, "fetch", async input => {
    const path = new URL(input).pathname;
    if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    return new Response(`<title>${path === "/book" ? "Guide" : "Reference"} | Example Site</title>`, {
      headers: { "content-type": "text/html" },
    });
  });
  assert.equal(await main(["verify-titles", file, "--json", "--pages", "1"]), 2);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(await main(["verify-titles", file, "--json", "--delay", "0"]), 1);
  const result = JSON.parse(log.mock.calls.at(-1).arguments[0]);
  assert.equal(result.checked, 2);
  assert.equal(result.mismatches[0].url, siteUrl + "/book");
  assert.deepEqual(result.unverified, []);
});

test("the MCP report stays local and large confirmations bind the title manifest content", async context => {
  const root = await mkdtemp(join(tmpdir(), "seo-mcp-title-test-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "scope.json");
  const calls = [];
  const toolContext = { root, fetch: async input => {
    const path = new URL(input).pathname;
    calls.push(path);
    if (path === "/robots.txt") return new Response("User-agent: *\nAllow: /");
    return new Response("<title>Actual title</title>", { headers: { "content-type": "text/html" } });
  } };
  const manifest = { siteUrl, pages: Array.from({ length: 5001 }, (_, index) => ({
    url: `/p/${index}`, expectedTitle: "Expected title",
  })) };
  await writeFile(file, JSON.stringify(manifest));
  const options = { manifest: "scope.json", delay: 0 };
  const initial = await verifyTitlesTool(toolContext, options);
  assert.equal(initial.status, "confirmation-required");
  manifest.pages[0].expectedTitle = "Changed title";
  await writeFile(file, JSON.stringify(manifest));
  const changed = await verifyTitlesTool(toolContext, {
    ...options, confirmLargeScan: true, confirmationId: initial.confirmationId,
  });
  assert.equal(changed.status, "confirmation-required");
  assert.notEqual(changed.confirmationId, initial.confirmationId);
  assert.deepEqual(calls, []);

  await writeFile(file, JSON.stringify({ ...manifest, pages: manifest.pages.slice(0, 1) }));
  await assert.rejects(verifyTitlesTool(toolContext, { ...options, output: "scope.json" }), /already exists/);
  assert.deepEqual(calls, []);
  const result = await verifyTitlesTool(toolContext, { ...options, output: "result.json" });
  assert.equal(result.status, "mismatch");
  assert.equal(result.checked, 1);
  assert.deepEqual(calls, ["/robots.txt", "/p/0"]);
  const report = JSON.parse(await readFile(join(root, "result.json"), "utf8"));
  assert.equal(report.mismatches[0].expectedTitle, "Changed title");
  assert.equal(report.mismatches[0].actualTitle, "Actual title");
  assert.equal(report.complete, true);
});
