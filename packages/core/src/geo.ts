import { parse } from "parse5";
import { extractSeoData } from "./html.js";
import { fetchRobots, isAllowedByRobots, parseRobots } from "./robots.js";
import { fetchWithRetry, readResponseBody } from "./fetcher.js";
import { createPerOriginRequestGate } from "./request-gate.js";
import { DEFAULT_USER_AGENT } from "./version.js";

export const GEO_BOTS = ["Googlebot", "Bingbot", "OAI-SearchBot", "GPTBot", "ClaudeBot", "PerplexityBot"] as const;
export interface GeoCheck {
  id: string;
  status: "pass" | "warning" | "recommendation" | "unknown";
  evidence: Record<string, unknown>;
  message: string;
}
export interface GeoPage { url: string; httpStatus: number | null; checks: GeoCheck[] }
export interface GeoReport {
  schemaVersion: 1;
  generatedAt: string;
  pages: GeoPage[];
  aiFiles: GeoPage[];
  limitations: string[];
}
interface Node {
  nodeName?: string; tagName?: string; value?: string;
  attrs?: Array<{ name: string; value: string }>; childNodes?: Node[];
}
const attr = (node: Node, name: string): string | undefined => node.attrs?.find(a => a.name === name)?.value;
function text(node: Node): string {
  if (["script", "style", "noscript", "template"].includes(node.tagName ?? "") || attr(node, "hidden") !== undefined || attr(node, "aria-hidden") === "true" || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attr(node, "style") ?? "")) return "";
  return node.nodeName === "#text" ? node.value ?? "" : (node.childNodes ?? []).map(text).join(" ");
}
function nodes(root: Node): Node[] { return [root, ...(root.childNodes ?? []).flatMap(nodes)]; }
function structuredNodes(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(structuredNodes);
  if (!value || typeof value !== "object") return [];
  const item = value as Record<string, unknown>;
  return [item, ...Object.values(item).flatMap(structuredNodes)];
}
/** Heuristic observations only: no schema.org conformance or AI visibility claim. */
export function inspectGeoHtml(url: string, html: string, status = 200, headers: Record<string, string> = {}): GeoPage {
  const checks: GeoCheck[] = [];
  const add = (id: string, state: GeoCheck["status"], message: string, evidence: Record<string, unknown> = {}): void => { checks.push({ id, status: state, message, evidence }); };
  const seo = extractSeoData(html);
  const all = nodes(parse(html) as unknown as Node);
  const visible = text(all.find(n => n.tagName === "body") ?? all[0]!).replace(/\s+/g, " ").trim();
  const challenge = headers["cf-mitigated"] === "challenge" || /<title[^>]*>\s*(?:Just a moment|Attention Required|Checking your browser)/i.test(html) || /id=["']challenge-form["']/i.test(html);
  add("geo-http", status >= 400 ? "warning" : "pass", "Observed HTTP response; does not establish access for a real bot", { status });
  add("geo-challenge", challenge ? "warning" : "pass", challenge ? "Possible challenge response detected" : "No known challenge marker detected", { detected: challenge });
  if (status >= 400 || challenge) {
    add("geo-content", "unknown", "Content and metadata checks skipped for an error or challenge response");
    return { url, httpStatus: status, checks };
  }
  if (!html.trim()) {
    add("geo-content", "unknown", "Empty response; HTML content unavailable");
    return { url, httpStatus: status, checks };
  }
  let base = url;
  try {
    if (seo.baseHref !== null) {
      const declaredBase = new URL(seo.baseHref, url);
      if (!/^(?:data|javascript):$/.test(declaredBase.protocol)) base = declaredBase.href;
    }
  } catch { /* Invalid base elements fall back to the response URL. */ }
  let canonical: string | null = null;
  try { if (seo.canonical) { const u = new URL(seo.canonical, base); if (/^https?:$/.test(u.protocol)) canonical = u.href; } } catch { /* Invalid declarations are reported below. */ }
  add("geo-canonical", canonical ? "pass" : "recommendation", canonical ? "Canonical declaration observed; target not independently checked" : "Review missing or invalid canonical declaration", { declared: seo.canonical, resolved: canonical, crossOrigin: canonical ? new URL(canonical).origin !== new URL(url).origin : null });
  const directives = all.filter(n => n.tagName === "meta" && /^(robots|googlebot|bingbot)$/i.test(attr(n, "name") ?? "")).map(n => ({ agent: attr(n, "name"), value: attr(n, "content") ?? "" }));
  if (headers["x-robots-tag"]) directives.push({ agent: "X-Robots-Tag", value: headers["x-robots-tag"] });
  const restrictions = directives.filter(d => /(?:\bnoindex\b|\bnone\b|\bnosnippet\b|\bmax-snippet\s*:|\bmax-image-preview\s*:|\bmax-video-preview\s*:|\bnoai\b|\bnoimageai\b)/i.test(d.value));
  const excludedRegions = all.filter(n => attr(n, "data-nosnippet") !== undefined).length;
  add("geo-snippet-directives", restrictions.length || excludedRegions ? "recommendation" : "pass", "Review declared restrictions by agent; restrictions can be intentional and are not proof of AI visibility", { restrictions, dataNosnippetRegions: excludedRegions });
  const candidates = all.filter(n => n.tagName === "main" || attr(n, "role") === "main");
  const articles = all.filter(n => n.tagName === "article");
  const primary = candidates.length ? candidates : articles;
  const mainText = primary.map(text).join(" ").replace(/\s+/g, " ").trim();
  add("geo-main-content", mainText ? "pass" : "recommendation", mainText ? "Text found in semantic main/article regions" : "No readable semantic main/article region found; review body fallback manually", { semanticRegion: candidates.length ? "main" : articles.length ? "article" : null, mainCharacters: mainText.length, bodyCharacters: visible.length, cssVisibilityVerified: false });
  const json = seo.jsonLd.filter(b => b.valid).flatMap(b => structuredNodes(b.value));
  const author = all.some(n => (n.tagName === "meta" && attr(n, "name") === "author" && Boolean(attr(n, "content"))) || /(?:^|\s)(?:author|creator)(?:\s|$)/.test(attr(n, "itemprop") ?? "") || /(?:^|\s)author(?:\s|$)/.test(attr(n, "rel") ?? "")) || json.some(n => n.author || n.creator);
  const source = all.some(n => (n.tagName === "blockquote" || n.tagName === "q") && Boolean(attr(n, "cite")) || n.tagName === "cite" && Boolean(text(n).trim()) || /(?:^|\s)(?:citation|isBasedOn)(?:\s|$)/.test(attr(n, "itemprop") ?? "")) || json.some(n => n.citation || n.isBasedOn);
  add("geo-author", author ? "pass" : "recommendation", author ? "Author/creator markup signal found; attribution not fact-checked" : "Consider explicit author attribution where relevant; absence is not a ranking error", { detected: Boolean(author) });
  add("geo-source", source ? "pass" : "recommendation", source ? "Citation/source markup signal found; source not fact-checked" : "Consider explicit sources where relevant; ordinary text attribution may require manual review", { detected: Boolean(source) });
  const malformed = seo.jsonLd.filter(b => !b.valid).length;
  const typed = json.filter(n => n["@type"]);
  const shapeErrors = json.flatMap((n, index) => {
    const errors: string[] = [];
    if (n["@type"] !== undefined && !(typeof n["@type"] === "string" && n["@type"].trim() || Array.isArray(n["@type"]) && n["@type"].length && n["@type"].every(t => typeof t === "string" && t.trim()))) errors.push(`Entity ${index}: @type must be a non-empty string or string array`);
    if (n["@id"] !== undefined && typeof n["@id"] !== "string") errors.push(`Entity ${index}: @id must be a string`);
    for (const key of ["author", "creator", "citation", "isBasedOn"]) if (n[key] !== undefined && (n[key] === null || typeof n[key] === "number" || typeof n[key] === "boolean")) errors.push(`Entity ${index}: ${key} has an invalid value shape`);
    return errors;
  });
  const microdata = all.filter(n => attr(n, "itemscope") !== undefined).length;
  const rdfa = all.filter(n => attr(n, "typeof") !== undefined).length;
  add("geo-structured-data", malformed || shapeErrors.length ? "warning" : seo.jsonLd.length || microdata || rdfa ? "pass" : "recommendation", malformed ? "Malformed JSON-LD detected" : "Structured-data signals only; schema vocabulary, required properties and visible-content agreement need review", { jsonLdBlocks: seo.jsonLd.length, malformed, shapeErrors, typedNodes: typed.length, untypedJsonLd: seo.jsonLd.length > 0 && !typed.length, microdataScopes: microdata, rdfaTypes: rdfa, schemaValidated: false });
  if (seo.jsonLd.length && !typed.length && !malformed) add("geo-structured-data-shape", "recommendation", "Valid JSON does not contain a typed structured-data entity");
  return { url, httpStatus: status, checks };
}

export interface GeoScanOptions { fetch?: typeof globalThis.fetch; signal?: AbortSignal; timeout?: number; delay?: number; checkAiFiles?: boolean }
/** Bounded, opt-in, same-origin scan. Does not impersonate search bots or request indexing. */
export async function scanGeo(urls: string[], options: GeoScanOptions = {}): Promise<GeoReport> {
  if (!urls.length || urls.length > 100) throw new Error("GEO requires 1–100 explicit URLs");
  const parsed = urls.map(value => new URL(value));
  const origin = parsed[0]!.origin;
  if (parsed.some(u => !/^https?:$/.test(u.protocol) || u.origin !== origin || u.username || u.password)) throw new Error("GEO URLs must be HTTP(S), same-origin and without credentials");
  const gate = createPerOriginRequestGate(options.delay ?? 100);
  const fetcher = options.fetch ?? globalThis.fetch;
  // Prevent a redirect from escaping the authorized origin, even without credentials.
  const boundedFetch: typeof globalThis.fetch = async (input, init) => {
    const value = input instanceof Request ? input.url : String(input);
    if (new URL(value).origin !== origin) throw new Error("Cross-origin GEO redirect not followed");
    return fetcher(input, init);
  };
  const policy = { fetch: boundedFetch, timeout: options.timeout ?? 10000, maxRedirects: 5, retries: 0, signal: options.signal, gate };
  const robots = await fetchRobots(origin, { ...policy, userAgent: DEFAULT_USER_AGENT, requestGate: gate });
  const robotsDocument = robots.status === null || robots.status >= 300 || !/<(?:!doctype|html|head|body)\b/i.test(robots.body);
  const robotsKnown = robotsDocument && robots.status !== null && (robots.status >= 200 && robots.status < 300 || robots.status >= 400 && robots.status < 500 && robots.status !== 429) && !robots.error;
  const robotsChecks = (url: string): GeoCheck[] => GEO_BOTS.map(bot => ({ id: "geo-robots", status: !robotsKnown ? "unknown" : isAllowedByRobots(url, { rules: robots.status !== null && robots.status >= 200 && robots.status < 300 ? parseRobots(robots.body, bot) : [], denyAll: robots.denyAll }) ? "pass" : "recommendation", message: "Declared robots.txt policy only; not verified bot access. Training restrictions may be intentional.", evidence: { bot, robotsStatus: robots.status, allowed: robotsKnown ? isAllowedByRobots(url, { rules: robots.status !== null && robots.status >= 200 && robots.status < 300 ? parseRobots(robots.body, bot) : [], denyAll: robots.denyAll }) : null } }));
  async function request(url: string, ai = false): Promise<GeoPage> {
    const checks = ai ? [] : robotsChecks(url);
    if (!robotsKnown || robots.denyAll || robots.status === 200 && !isAllowedByRobots(url, robots)) return { url, httpStatus: null, checks: [...checks, { id: ai ? "geo-ai-file" : "geo-content", status: "unknown", message: "Not fetched: scanner robots policy blocks access or is unavailable", evidence: {} }] };
    try {
      const { response } = await fetchWithRetry(url, { headers: { "user-agent": DEFAULT_USER_AGENT, accept: ai ? "text/plain,text/markdown;q=0.9" : "text/html" } }, policy);
      const { text: body } = await readResponseBody(response, ai ? 512 * 1024 : 2 * 1024 * 1024);
      const headers = { "x-robots-tag": response.headers.get("x-robots-tag") ?? "", "cf-mitigated": response.headers.get("cf-mitigated") ?? "" };
      if (ai) {
        const plausible = headers["cf-mitigated"] !== "challenge" && response.ok && /^(text\/plain|text\/markdown)/i.test(response.headers.get("content-type") ?? "") && Boolean(body.trim()) && !/<(?:!doctype|html)\b/i.test(body);
        return { url, httpStatus: response.status, checks: [{ id: "geo-ai-file", status: plausible ? "pass" : response.status === 404 || response.status === 410 ? "recommendation" : "unknown", message: plausible ? "Optional AI guidance file observed; content is not a standard or visibility guarantee" : "Optional AI guidance file absent or not confirmed; not an SEO requirement", evidence: { optional: true, required: false, plausibleText: plausible, contentType: response.headers.get("content-type") } }] };
      }
      if (!/html/i.test(response.headers.get("content-type") ?? "")) return { url, httpStatus: response.status, checks: [...checks, { id: "geo-http", status: response.status >= 400 ? "warning" : "pass", message: "Observed non-HTML HTTP response", evidence: { status: response.status } }, { id: "geo-content", status: "unknown", message: "Non-HTML response; content not analyzed", evidence: { status: response.status } }] };
      const page = inspectGeoHtml(response.url || url, body, response.status, headers);
      return { ...page, url, checks: [...checks, ...page.checks] };
    } catch (error) {
      if (options.signal?.aborted) throw error;
      return { url, httpStatus: null, checks: [...checks, { id: "geo-request", status: "unknown", message: "Request failed; no zero-valued substitute", evidence: { error: error instanceof Error ? error.message : String(error) } }] };
    }
  }
  const pages: GeoPage[] = [];
  for (const url of new Set(parsed.map(u => u.href))) pages.push(await request(url));
  const aiFiles: GeoPage[] = [];
  if (options.checkAiFiles !== false) for (const path of ["/llms.txt", "/llms-full.txt"]) aiFiles.push(await request(new URL(path, origin).href, true));
  return { schemaVersion: 1, generatedAt: new Date().toISOString(), pages, aiFiles, limitations: ["No real-bot access, server/CDN logs, Google indexing or AI-answer visibility verification.", "HTTP and challenge results apply only to the scanner's request.", "Content signals are heuristics, not quality scores or schema.org validation.", "AI guidance files are optional recommendations, not ranking requirements."] };
}
