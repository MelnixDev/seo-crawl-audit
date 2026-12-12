import type { Issue, PageSnapshot, ScanConfigV1 } from "../types.js";
import { createIssue } from "./registry.js";

type Policy = NonNullable<ScanConfigV1["languages"]>;

function expectedLanguage(path: string, policy: Policy): string | null | undefined {
  if (policy.overrides && Object.hasOwn(policy.overrides, path)) return policy.overrides[path];
  let longest = -1;
  let expected: string | undefined;
  for (const [route, mapping] of Object.entries(policy.routes ?? {})) {
    const prefix = route.slice(0, -":locale/".length);
    if (!path.startsWith(prefix) || prefix.length <= longest) continue;
    longest = prefix.length;
    const slug = path.slice(prefix.length).split("/")[0]!;
    expected = Object.hasOwn(mapping, slug) ? mapping[slug] : undefined;
  }
  return expected;
}

function locale(value: string | null): Intl.Locale | undefined {
  if (!value) return undefined;
  try { return new Intl.Locale(value); } catch { return undefined; }
}

function matches(expected: Intl.Locale, actual: Intl.Locale): boolean {
  return expected.language === actual.language && (!expected.region || expected.region === actual.region)
    && (!expected.script || expected.script === actual.script);
}

function eligible(page: PageSnapshot): boolean {
  return !page.error && !page.blockedByRobots && page.status === 200 && !page.redirectChain.length
    && (!page.finalUrl || page.finalUrl === page.url)
    && (!page.contentType || /^(text\/html|application\/xhtml\+xml)\b/i.test(page.contentType));
}

export function languagesIssues(page: PageSnapshot, policy: Policy, pages: Map<string, PageSnapshot>): Issue[] {
  const issues: Issue[] = [];
  if (!eligible(page)) return issues;
  const path = new URL(page.url).pathname;
  const expected = expectedLanguage(path, policy);
  if (expected === null) return issues;
  const required = locale(expected ?? null);
  const declared = locale(page.lang);
  if (required && (!page.lang || (declared && !matches(required, declared)))) {
    issues.push(createIssue("route-language-mismatch", page.url, "Missing or unexpected HTML language for this route",
      { actual: { path, expected, lang: page.lang } }));
  }
  if (!policy.hreflang) return issues;
  const targets = new Map<string, Set<string>>();
  for (const { lang, url } of page.hreflang) {
    const tag = lang.toLowerCase() === "x-default" ? "x-default" : locale(lang)?.baseName;
    if (!tag || !url) continue;
    const urls = targets.get(tag) ?? new Set<string>();
    urls.add(url);
    targets.set(tag, urls);
  }
  for (const [tag, urls] of targets) {
    if (urls.size > 1) issues.push(createIssue("conflicting-hreflang", page.url, "One hreflang tag points to different URLs",
      { actual: { tag, urls: [...urls].sort() } }, tag));
    if (tag === "x-default") continue;
    const alternate = new Intl.Locale(tag);
    for (const url of urls) {
      const target = pages.get(url);
      if (!target || !eligible(target) || expectedLanguage(new URL(url).pathname, policy) === null) continue;
      const actual = locale(target.lang);
      if (actual && !matches(alternate, actual) && !matches(actual, alternate)) {
        issues.push(createIssue("hreflang-language-mismatch", page.url, "Alternate page language conflicts with hreflang",
          { actual: { tag, url, lang: target.lang } }, { tag, url }));
      }
    }
  }
  return issues;
}
