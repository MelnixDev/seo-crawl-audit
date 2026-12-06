import test from "node:test";
import assert from "node:assert/strict";
import { createPlaywrightRenderer } from "../packages/renderer-playwright/dist/index.js";

function fakePlaywright() {
  const state = { args: [], blockedUrls: [], contexts: 0, serviceWorkers: "", socketsClosed: 0, socketsConnected: 0, active: 0, maximum: 0, aborted: 0, continued: 0, pagesClosed: 0, contextClosed: 0, browserClosed: 0 };
  const module = {
    chromium: {
      async launch({ args }) {
        state.args = args;
        return {
          async newContext(options) {
            state.contexts += 1;
            state.serviceWorkers = options.serviceWorkers;
            let handler;
            let sockets;
            return {
              async route(_pattern, value) { handler = value; },
              async routeWebSocket(match, handler) { sockets = { match, handler }; },
              async newPage() {
                return {
                  on() {},
                  async goto(url) {
                    state.active += 1;
                    state.maximum = Math.max(state.maximum, state.active);
                    const requests = [
                      ["media", "https://example.com/movie.mp4"],
                      ["script", "https://example.com/app.js"],
                      ["script", "https://www.googletagmanager.com/gtm.js?id=GTM-example"],
                      ["fetch", "https://region1.google-analytics.com/g/collect"],
                      ["fetch", "https://analytics.google.com/g/collect"],
                      ["image", "https://www.facebook.com/tr?id=123"],
                      ["fetch", "https://example.com/_vercel/insights/view"],
                      ["fetch", "https://example.com/wp-content/matomo.php"],
                      ["script", "https://google-analytics.com.example.com/app.js"],
                      ["fetch", "https://example.com/api/collect"],
                      ["xhr", "https://www.facebook.com/help"],
                    ];
                    await Promise.all(requests.map(([resourceType, address]) => handler({
                      request: () => ({ resourceType: () => resourceType, url: () => address }),
                      abort: async () => { state.aborted += 1; state.blockedUrls.push(address); },
                      continue: async () => { state.continued += 1; },
                    })));
                    for (const address of ["wss://rs.fullstory.com/rec", "wss://example.com/live"]) {
                      if (sockets.match(new URL(address))) {
                        await sockets.handler({ close: async () => { state.socketsClosed += 1; } });
                      } else state.socketsConnected += 1;
                    }
                    await new Promise((resolve) => setTimeout(resolve, 10));
                    state.active -= 1;
                    const request = { url: () => url, redirectedFrom: () => null, response: async () => null };
                    return { status: () => 200, headers: async () => ({ "content-type": "text/html" }), request: () => request };
                  },
                  async waitForLoadState() {},
                  async content() { return "<html><body><h1>Rendered</h1></body></html>"; },
                  url() { return "https://example.com/rendered"; },
                  async close() { state.pagesClosed += 1; },
                };
              },
              async close() { state.contextClosed += 1; },
            };
          },
          async close() { state.browserClosed += 1; },
        };
      },
    },
  };
  return { module, state };
}

const request = (url) => ({ url, timeout: 1_000, maxResponseBytes: 10_000, userAgent: "seo-audit/test" });

test("Playwright renderer blocks known analytics in one isolated context and preserves application resources", async () => {
  const fake = fakePlaywright();
  const renderer = await createPlaywrightRenderer({ playwright: fake.module, concurrency: 2, networkIdleTimeout: 0 });
  const results = await Promise.all([
    renderer.render(request("https://example.com/one")),
    renderer.render(request("https://example.com/two")),
    renderer.render(request("https://example.com/three")),
  ]);
  assert.equal(renderer.id, "playwright-chromium-v2");
  assert.equal(fake.state.maximum, 2);
  assert.equal(fake.state.contexts, 1);
  assert.equal(fake.state.serviceWorkers, "block");
  assert.equal(fake.state.aborted, 21);
  assert.match(fake.state.args[0], /MAP \*\.google-analytics\.com ~NOTFOUND/);
  assert.match(fake.state.args[0], /MAP \*\.google-analytics\.com\. ~NOTFOUND/);
  assert.deepEqual([...new Set(fake.state.blockedUrls)].sort(), [
    "https://analytics.google.com/g/collect",
    "https://example.com/_vercel/insights/view",
    "https://example.com/movie.mp4",
    "https://example.com/wp-content/matomo.php",
    "https://region1.google-analytics.com/g/collect",
    "https://www.facebook.com/tr?id=123",
    "https://www.googletagmanager.com/gtm.js?id=GTM-example",
  ]);
  assert.equal(fake.state.continued, 12);
  assert.equal(fake.state.socketsClosed, 3);
  assert.equal(fake.state.socketsConnected, 3);
  assert.equal(results[0].finalUrl, "https://example.com/rendered");
  assert.match(results[0].html, /Rendered/);
  await renderer.close();
  await renderer.close();
  assert.equal(fake.state.contextClosed, 1);
  assert.equal(fake.state.browserClosed, 1);
});

test("Playwright renderer reports invalid setup without falling back", async () => {
  await assert.rejects(createPlaywrightRenderer({ concurrency: 0, playwright: {} }), /positive integer/);
  await assert.rejects(createPlaywrightRenderer({ playwright: { chromium: { launch: async () => { throw new Error("missing binary"); } } } }), /playwright install chromium/);
});

for (const moduleType of ["module", "commonjs"]) {
  test(`resolves optional ${moduleType} Playwright from the consumer project outside the CLI installation`, async (context) => {
    const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { promisify } = await import("node:util");
    const { execFile } = await import("node:child_process");
    const project = await mkdtemp(join(tmpdir(), "seo-consumer-playwright-"));
    context.after(() => rm(project, { recursive: true, force: true }));
    await mkdir(join(project, "node_modules/playwright"), { recursive: true });
    await writeFile(join(project, "node_modules/playwright/package.json"), JSON.stringify({ name: "playwright", type: moduleType, exports: "./index.js" }));
    const api = '{ chromium: { launch: async () => ({ close: async () => {} }) } }';
    const source = moduleType === "module" ? `export const chromium = (${api}).chromium;` : `const api = ${api}; module.exports = api;`;
    await writeFile(join(project, "node_modules/playwright/index.js"), source);
    const moduleUrl = new URL("../packages/renderer-playwright/dist/index.js", import.meta.url).href;
    const script = `const { createPlaywrightRenderer } = await import(${JSON.stringify(moduleUrl)}); const renderer = await createPlaywrightRenderer(); await renderer.close(); console.log("consumer peer resolved");`;
    const result = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", script], { cwd: project });
    assert.match(result.stdout, /consumer peer resolved/);
  });
}
