import { Buffer } from "node:buffer";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { PageRenderer, PageRenderRequest, PageRenderResult } from "@seo-crawl-audit/core";
import { analyticsHostResolverRules, isAnalyticsRequest } from "./analytics.js";

interface PwRequest {
  url(): string;
  resourceType(): string;
  redirectedFrom(): PwRequest | null;
  response(): Promise<PwResponse | null>;
}

interface PwResponse {
  status(): number;
  headers(): Promise<Record<string, string>>;
  request(): PwRequest;
}

interface PwRoute {
  request(): PwRequest;
  abort(): Promise<void>;
  continue(): Promise<void>;
}

interface PwDownload { cancel(): Promise<void> }

interface PwWebSocketRoute {
  close(): Promise<void>;
}

interface PwPage {
  on(event: "download", handler: (download: PwDownload) => void): void;
  goto(url: string, options: { waitUntil: "domcontentloaded"; timeout: number }): Promise<PwResponse | null>;
  waitForLoadState(state: "networkidle", options: { timeout: number }): Promise<void>;
  content(): Promise<string>;
  url(): string;
  close(): Promise<void>;
}

interface PwContext {
  route(pattern: string, handler: (route: PwRoute) => Promise<void>): Promise<void>;
  routeWebSocket(pattern: (url: URL) => boolean, handler: (route: PwWebSocketRoute) => Promise<void>): Promise<void>;
  newPage(): Promise<PwPage>;
  close(): Promise<void>;
}

interface PwBrowser {
  newContext(options: { userAgent: string; acceptDownloads: false; serviceWorkers: "block" }): Promise<PwContext>;
  close(): Promise<void>;
}

interface PwModule {
  chromium: { launch(options: { headless: boolean; args: string[] }): Promise<PwBrowser> };
}

export interface PlaywrightRendererOptions {
  concurrency?: number;
  headless?: boolean;
  networkIdleTimeout?: number;
  playwright?: unknown;
}

function playwrightExports(module: { default?: unknown }): PwModule {
  // require.resolve can select Playwright's CJS entry, whose import namespace
  // exposes the API under default rather than synthetic named exports.
  return (module.default ?? module) as PwModule;
}

async function loadPlaywright(value?: unknown): Promise<PwModule> {
  if (value) return value as PwModule;
  try {
    const moduleName = "playwright";
    // npx/global CLI installations are outside the consumer's node_modules.
    // Prefer the optional peer installed in the project running the scan.
    const projectRequire = createRequire(resolve(process.cwd(), "package.json"));
    let moduleUrl: string;
    try { moduleUrl = pathToFileURL(projectRequire.resolve(moduleName)).href; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "MODULE_NOT_FOUND") throw error;
      return playwrightExports(await import(moduleName));
    }
    return playwrightExports(await import(moduleUrl));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    const message = code === "MODULE_NOT_FOUND" || code === "ERR_MODULE_NOT_FOUND"
      ? "Playwright is not installed. Run: npm install --save-dev playwright && npx playwright install chromium"
      : `Playwright could not be loaded: ${error instanceof Error ? error.message : String(error)}`;
    throw new Error(message, { cause: error });
  }
}

function createSemaphore(limit: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  return async function acquire(): Promise<() => void> {
    if (active >= limit) await new Promise<void>((resolve) => queue.push(resolve));
    active += 1;
    return () => {
      active -= 1;
      queue.shift()?.();
    };
  };
}

async function redirects(response: PwResponse): Promise<PageRenderResult["redirectChain"]> {
  const chain: PageRenderResult["redirectChain"] = [];
  let previous = response.request().redirectedFrom();
  while (previous) {
    const previousResponse = await previous.response();
    const headers = await previousResponse?.headers();
    chain.unshift({ url: previous.url(), status: previousResponse?.status() ?? 0, location: headers?.location ?? null });
    previous = previous.redirectedFrom();
  }
  return chain;
}

export async function createPlaywrightRenderer(options: PlaywrightRendererOptions = {}): Promise<PageRenderer> {
  const concurrency = options.concurrency ?? 2;
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error("Playwright renderer concurrency must be a positive integer");
  const playwright = await loadPlaywright(options.playwright);
  let browser: PwBrowser;
  try {
    browser = await playwright.chromium.launch({
      headless: options.headless ?? true,
      args: [`--host-resolver-rules=${analyticsHostResolverRules}`],
    });
  } catch (error) {
    throw new Error("Chromium could not start. Run: npx playwright install chromium", { cause: error });
  }
  let context: Promise<PwContext> | null = null;
  let contextUserAgent: string | null = null;
  const acquire = createSemaphore(concurrency);
  let closed = false;

  async function createProtectedContext(userAgent: string): Promise<PwContext> {
    const created = await browser.newContext({ userAgent, acceptDownloads: false, serviceWorkers: "block" });
    try {
      await created.route("**/*", async route => {
        const request = route.request();
        if (request.resourceType() === "media" || isAnalyticsRequest(request.url())) await route.abort();
        else await route.continue();
      });
      await created.routeWebSocket(url => isAnalyticsRequest(url.href), route => route.close());
      return created;
    } catch (error) {
      await created.close().catch(() => undefined);
      throw error;
    }
  }

  return {
    id: "playwright-chromium-v2",
    async render(request: PageRenderRequest): Promise<PageRenderResult> {
      if (closed) throw new Error("Playwright renderer is closed");
      const release = await acquire();
      let page: PwPage | null = null;
      try {
        request.signal?.throwIfAborted();
        if (!context) {
          contextUserAgent = request.userAgent;
          context = createProtectedContext(request.userAgent);
        } else if (contextUserAgent !== request.userAgent) {
          throw new Error("A Playwright renderer cannot mix user agents in one browser context");
        }
        page = await (await context).newPage();
        page.on("download", (download) => { void download.cancel(); });
        const abort = () => { void page?.close(); };
        request.signal?.addEventListener("abort", abort, { once: true });
        try {
          const response = await page.goto(request.url, { waitUntil: "domcontentloaded", timeout: request.timeout });
          if (!response) throw new Error(`Playwright did not receive a document response for ${request.url}`);
          if ((options.networkIdleTimeout ?? 2_000) > 0) {
            try { await page.waitForLoadState("networkidle", { timeout: Math.min(request.timeout, options.networkIdleTimeout ?? 2_000) }); }
            catch (error) { if (request.signal?.aborted) throw error; }
          }
          request.signal?.throwIfAborted();
          const html = await page.content();
          const responseBytes = Buffer.byteLength(html);
          if (responseBytes > request.maxResponseBytes) throw new Error(`rendered HTML exceeds ${request.maxResponseBytes} bytes`);
          const headers = await response.headers();
          return { finalUrl: page.url(), status: response.status(), headers, html, responseBytes, redirectChain: await redirects(response) };
        } finally {
          request.signal?.removeEventListener("abort", abort);
        }
      } finally {
        await page?.close().catch(() => undefined);
        release();
      }
    },
    async close(): Promise<void> {
      if (closed) return;
      closed = true;
      const activeContext = await context?.catch(() => undefined);
      await activeContext?.close();
      await browser.close();
    },
  };
}
