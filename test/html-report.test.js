import test from "node:test";
import assert from "node:assert/strict";
import { buildLocalComparison, getRuleDefinitions, migrateSnapshot, renderReport as renderHtmlReport } from "../packages/core/dist/index.js";

function embeddedReport(html) {
  const encoded = html.match(/const report=([\s\S]*?);\n  const issueString=/)?.[1];
  assert.ok(encoded);
  const report = JSON.parse(encoded);
  report.issues = report.issueRows.map((row) => ({ fingerprint: row[0], localized: {
    en: { rule: report.issueStrings[row[15]], message: row[16] },
    uk: { rule: report.issueStrings[row[18]], message: row[19] },
  } }));
  return report;
}

test("local comparison header shows coverage and escapes group labels", () => {
  const before = migrateSnapshot({ schemaVersion: 1, startUrl: "https://example.com/", pages: [{ url: "https://example.com/", status: 200 }] });
  const after = migrateSnapshot({ schemaVersion: 1, startUrl: "https://example.com/", pages: [{ url: "https://example.com/", status: 200 }] });
  const { diff, summary } = buildLocalComparison(before, after, { evaluatedAt: "2026-09-23T00:00:00.000Z" });
  summary.byRule.push({ id: '"><script>alert(1)</script>', counts: { new: 1, ongoing: 0, resolved: 0, unchanged: 0 }, affectedPages: 1 });
  summary.byTemplate.push({ id: "https://example.com/", counts: { new: 1, ongoing: 0, resolved: 0, unchanged: 0 }, affectedPages: 1 });
  const html = renderHtmlReport({ mode: "check", startUrl: after.siteUrl, pages: after.pages, previousPages: before.pages, newIssues: diff.newIssues, comparison: { kind: "local", summary } });
  assert.match(html, /id="local-comparison"/);
  assert.match(html, /Порівняння локальних запусків/);
  assert.match(html, /data-comparison-rule="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;"/);
  assert.doesNotMatch(html, /data-comparison-rule=""><script>/);
  assert.match(html, /Coverage/);
  assert.match(html, /data-comparison-template="https:\/\/example\.com\/"/);
  assert.doesNotMatch(html, /"previousPages"/);
});

test("renders a self-contained filterable report and escapes embedded data", () => {
  const html = renderHtmlReport({
    mode: "scan",
    startUrl: "https://example.com/",
    generatedAt: "2026-07-30T00:00:00.000Z",
    pages: [{ url: "https://example.com/" }],
    issues: [
      {
        severity: "warning",
        rule: "missing-description",
        url: "https://example.com/?value=</script><script>alert(1)</script>",
        message: "Missing description",
        before: undefined,
        after: null,
      },
    ],
  });

  assert.match(html, /id="search"/);
  assert.match(html, /id="severity"/);
  assert.match(html, /id="rule"/);
  assert.match(html, /id="page-size"/);
  assert.match(html, /id="previous"/);
  assert.match(html, /id="next"/);
  assert.match(html, /<time id="generated-at" datetime="2026-07-30T00:00:00\.000Z">/);
  assert.match(html, /Intl\.DateTimeFormat/);
  assert.match(html, /id="clear-filters"/);
  assert.match(html, /id="language"/);
  assert.match(html, /class="logo product-mark"/);
  assert.match(html, /aria-label="SEO Crawl Audit logo"/);
  assert.match(html, /id="analytics"/);
  assert.match(html, /data-view="metrics"/);
  assert.match(html, /data-view="pages"/);
  assert.match(html, /id="pages-view"/);
  assert.match(html, /id="page-search"/);
  assert.match(html, /This report contains URLs only/);
  assert.match(html, /id="metrics-view"/);
  assert.match(html, /rel="icon" href="data:image\/jpeg;base64,/);
  assert.match(html, /function renderMetrics/);
  assert.match(html, /id="metrics-hero"/);
  assert.match(html, /id="metrics-insights"/);
  assert.match(html, /id="metrics-groups"/);
  assert.match(html, /Sitemap crawl coverage/);
  assert.match(html, /Search visibility/);
  assert.match(html, /id="severity-chart"/);
  assert.match(html, /id="rules-chart"/);
  assert.match(html, /id="distribution-chart"/);
  assert.match(html, /id="templates-chart"/);
  assert.match(html, /id="template"/);
  assert.match(html, /function applyChartFilter/);
  assert.match(html, /data-chart-filter/);
  assert.match(html, /conic-gradient/);
  assert.match(html, /<option value="uk">Українська<\/option>/);
  assert.match(html, /No SEO issues found/);
  assert.match(html, /No matching issues/);
  assert.match(html, /SEO-проблем не знайдено/);
  assert.match(html, /Статистика проблем/);
  assert.match(html, /language\.addEventListener\("change"/);
  assert.match(html, /const issueSearchIndex=report\.issues\.map/);
  assert.match(html, /setTimeout\(\(\)=>\{currentPage=1;render\(\)\},150\)/);
  assert.match(html, /locale==="uk"\?issue\.documentationUrl\.replace\("\/docs\/rules\.md#","\/docs\/rules\.uk\.md#"\)/);
  assert.match(html, /seo-crawl-audit-"\+locale\+"\.csv/);
  assert.match(html, /SEO baseline audit/);
  assert.doesNotMatch(
    html,
    /<\/script><script>alert\(1\)<\/script>/,
  );
  assert.match(html, /\\u003c\/script\\u003e/);
  const script = html.match(/<script>([\s\S]*)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Function(script));
});

test("renders a bilingual detailed Page Explorer without embedding unused page data", () => {
  const page = {
    url: "https://example.com/product/1",
    finalUrl: "https://example.com/product/1",
    status: 200,
    contentType: "text/html; charset=utf-8",
    blockedByRobots: false,
    error: null,
    title: "=Formula-like title",
    description: "Product description",
    canonical: "https://example.com/product/1",
    canonicalRaw: "/product/1",
    robots: "index,follow",
    xRobotsTag: null,
    lang: "uk",
    h1Count: 1,
    openGraph: { title: null, description: null, image: null },
    twitter: { card: null, title: null, description: null, image: null },
    hreflang: [],
    jsonLd: [{ valid: true, value: { secretUnusedPayload: "must-not-be-embedded" } }],
    images: [],
    links: ["https://example.com/about", "https://outside.example/"],
    internalLinks: ["https://example.com/about"],
    externalLinks: ["https://outside.example/"],
    wordCount: 120,
    contentHash: "unused-content-hash",
    depth: 2,
    redirectChain: [],
    responseBytes: 4_096,
  };
  const html = renderHtmlReport({
    pages: [{ url: page.url }],
    pageDetails: [page],
    issues: [{ rule: "missing-description", ruleId: "missing-description", scope: "page", severity: "warning", url: page.url, message: "Fixture", lifecycle: "current" }],
  });
  assert.match(html, /Сторінки/);
  assert.match(html, /Заборон не виявлено/);
  assert.match(html, /function renderPages/);
  assert.match(html, /function openPage/);
  assert.match(html, /function openIssuesForPage/);
  assert.match(html, /issue\.url!==exactIssueUrl/);
  assert.match(html, /localized\.remediation/);
  assert.match(html, /setTimeout\(\(\)=>\{pagesCurrentPage=1;renderPages\(\)\},200\)/);
  assert.match(html, /seo-crawl-audit-pages-/);
  assert.doesNotMatch(html, /secretUnusedPayload|unused-content-hash/);
  const report = embeddedReport(html);
  assert.equal(report.pageExplorer.pages.length, 1);
  assert.equal(report.pageExplorer.pages[0].ix, "allowed");
  assert.deepEqual(report.pageExplorer.pages[0].counts, { error: 0, warning: 1, info: 0 });
});

test("Page Explorer keeps unknown, redirect, XHTML, and none indexability distinct", () => {
  const base = {
    url: "https://example.com/base",
    finalUrl: "https://example.com/base",
    status: 200,
    contentType: "text/html",
    blockedByRobots: false,
    error: null,
    title: null,
    description: null,
    canonical: null,
    canonicalRaw: null,
    robots: null,
    xRobotsTag: null,
    lang: null,
    h1Count: 0,
    openGraph: { title: null, description: null, image: null },
    twitter: { card: null, title: null, description: null, image: null },
    hreflang: [],
    jsonLd: [],
    images: [],
    links: [],
    internalLinks: [],
    externalLinks: [],
    wordCount: 0,
    contentHash: null,
    depth: 0,
    redirectChain: [],
    responseBytes: 0,
  };
  const pageDetails = [
    { ...base, url: "https://example.com/unknown-status", finalUrl: null, status: null },
    { ...base, url: "https://example.com/unknown-type", finalUrl: "https://example.com/unknown-type", contentType: null },
    { ...base, url: "https://example.com/redirect", finalUrl: "https://example.com/final", redirectChain: [{ url: "https://example.com/redirect", status: 301, location: "https://example.com/final" }] },
    { ...base, url: "https://example.com/xhtml", finalUrl: "https://example.com/xhtml", contentType: "application/xhtml+xml" },
    { ...base, url: "https://example.com/none", finalUrl: "https://example.com/none", robots: "none" },
  ];
  const html = renderHtmlReport({ pages: pageDetails.map(({ url }) => ({ url })), pageDetails, issues: [] });
  const report = embeddedReport(html);
  assert.deepEqual(report.pageExplorer.pages.map((page) => page.ix), ["unknown", "unknown", "redirect", "allowed", "noindex"]);
});

test("large reports warn users and continue to render only paginated rows", () => {
  const issue = {
    severity: "warning",
    rule: "missing-description",
    url: "https://example.com/page",
    message: "Missing description",
  };
  const html = renderHtmlReport({ pages: [], issues: Array.from({ length: 25_001 }, () => issue) });
  assert.match(html, /id="large-report-notice"/);
  assert.match(html, /понад 25 000 проблем/);
  assert.match(html, /const visible=groups\?\[\]:lastFiltered\.slice\(\(currentPage-1\)\*rowsPerPage,currentPage\*rowsPerPage\)/);
  assert.match(html, /drawGroups\(groups\.slice\(offset,offset\+rowsPerPage\),offset\)/);
  assert.doesNotMatch(html, /<tbody id="issues"><tr>/);
});

test("embeds deterministic interactive chart statistics", () => {
  const issue = (rule, severity, owner, lifecycle, index) => ({
    fingerprint: `chart-${index}`,
    ruleId: rule,
    rule,
    severity,
    scope: "page",
    owner,
    url: `https://example.com/${index}`,
    message: rule,
    evidence: {},
    remediation: "Fix it",
    documentationUrl: "https://example.com/docs",
    lifecycle,
  });
  const html = renderHtmlReport({
    mode: "check",
    pages: [{ url: "https://example.com/" }, { url: "https://example.com/a" }],
    targetPages: 10,
    newIssues: [
      issue("missing-h1", "error", "content", "new", 1),
      issue("missing-h1", "warning", "content", "new", 2),
    ],
    ongoingIssues: [issue("missing-title", "error", "seo", "ongoing", 3)],
    resolvedIssues: [issue("missing-description", "info", "developer", "resolved", 4)],
  });

  const report = embeddedReport(html);
  assert.deepEqual(report.statistics, {
    total: 4,
    pagesChecked: 2,
    targetPages: 10,
    affectedPages: 4,
    severity: { error: 2, warning: 1, info: 1 },
    rules: [
      { id: "missing-h1", count: 2 },
      { id: "missing-description", count: 1 },
      { id: "missing-title", count: 1 },
    ],
    owners: { content: 2, seo: 1, developer: 1 },
    lifecycle: { new: 2, ongoing: 1, resolved: 1 },
    templates: [{ template: "/:id", issueCount: 4, affectedPages: 4 }],
    priorities: [
      { rule: "missing-h1", severity: "error", owner: "content", count: 2, affectedPages: 2 },
      { rule: "missing-title", severity: "error", owner: "seo", count: 1, affectedPages: 1 },
    ],
  });
  assert.match(html, /What to fix first/);
  assert.match(html, /Що виправити спочатку/);
  assert.match(html, /Select a chart item to filter the issue table/);
  assert.match(html, /Виберіть елемент діаграми, щоб відфільтрувати проблеми/);
  assert.match(html, /report\.mode==="check"\?text\.analytics\.lifecycle:text\.analytics\.owners/);
  assert.match(html, /kind==="template"/);
  assert.match(html, /button\.setAttribute\("aria-pressed"/);
});

test("embeds Ukrainian text for every built-in rule without changing issue identity", () => {
  const definitions = getRuleDefinitions();
  const html = renderHtmlReport({
    mode: "scan",
    startUrl: "https://example.com/",
    pages: [{ url: "https://example.com/" }],
    issues: definitions.map((definition, index) => ({
      fingerprint: `stable-${index}`,
      ruleId: definition.id,
      rule: definition.id,
      severity: definition.severity,
      scope: definition.scope,
      owner: definition.owner,
      url: `https://example.com/${index}`,
      message: "English example",
      evidence: { actual: index },
      remediation: definition.remediation,
      documentationUrl: `https://example.com/docs/${definition.id}`,
    })),
  });

  const report = embeddedReport(html);
  assert.equal(report.issues.length, definitions.length);
  assert.deepEqual(
    report.issues.map((issue) => issue.fingerprint),
    definitions.map((_, index) => `stable-${index}`),
  );
  for (const issue of report.issues) {
    assert.ok(issue.localized.en.rule);
    assert.ok(issue.localized.uk.rule);
    assert.notEqual(issue.localized.uk.message, "English example");
    assert.notEqual(
      issue.localized.uk.remediation,
      "Перевірте проблему та підтвердьте очікувану поведінку.",
    );
  }
  assert.match(html, /Сторінка не містить заголовка H1/);
  assert.match(html, /Додайте один зрозумілий основний заголовок/);
  assert.match(html, /estimate:\{en:"Estimate",uk:"Орієнтовно"\}/);
});

test("marks an in-progress scan as partial and shows its target", () => {
  const html = renderHtmlReport({
    mode: "scan",
    startUrl: "https://example.com/",
    generatedAt: "2026-07-30T00:00:00.000Z",
    pages: [{ url: "https://example.com/" }],
    issues: [],
    partial: true,
    targetPages: 100,
  });

  assert.match(html, /Partial SEO scan report/);
  assert.match(html, /Partial results/);
  assert.match(html, /1 \/ 100/);
  assert.match(html, /Run the same scan command again to resume/);
  assert.match(html, /What was found/);
  assert.doesNotMatch(html, /<th>Before<\/th>/);
});

test("labels a coverage-aware partial diff as an incomplete comparison", () => {
  const html = renderHtmlReport({
    mode: "check",
    startUrl: "https://example.com/",
    pages: [{ url: "https://example.com/" }],
    issues: [],
    complete: false,
  });

  assert.match(html, /Incomplete comparison/);
  assert.match(html, /unchecked pages are not marked missing or resolved/);
  assert.match(html, /id="pages-partial"/);
});

test("labels a page-limited scan as incomplete without calling it interrupted", () => {
  const html = renderHtmlReport({
    mode: "scan",
    startUrl: "https://example.com/",
    pages: [{ url: "https://example.com/" }],
    issues: [],
    partial: false,
    complete: false,
  });
  assert.match(html, /id="pages-partial"/);
  assert.match(html, /Only pages completed by this incomplete crawl are listed/);
  assert.doesNotMatch(html, /<title>Partial SEO scan report/);
});

test("renders local history as a self-contained bilingual trend chart", () => {
  const html = renderHtmlReport({
    startUrl: "https://example.com/",
    pages: [{ url: "https://example.com/" }],
    issues: [],
    history: {
      siteUrl: "https://example.com/",
      points: [
        { generatedAt: "2026-01-01T00:00:00.000Z", siteUrl: "https://example.com/", pages: 10, affectedPages: 4, errors: 2, warnings: 5, info: 1, newIssues: 0, resolvedIssues: 0, sitemapUrls: 10, maxDepth: 2, partial: false },
        { generatedAt: "2026-01-02T00:00:00.000Z", siteUrl: "https://example.com/", pages: 12, affectedPages: 2, errors: 1, warnings: 2, info: 1, newIssues: 1, resolvedIssues: 4, sitemapUrls: 12, maxDepth: 3, partial: false },
      ],
    },
  });
  assert.match(html, /id="history-panel"/);
  assert.match(html, /id="history-chart"/);
  assert.match(html, /function renderHistory/);
  assert.match(html, /Локальна історія сканувань/);
  assert.match(html, /trend-line trend-/);
  assert.match(html, /\.trend-chart \.trend-line\{fill:none\}/);
  assert.match(html, /\.trend-info\{stroke:var\(--chart-info\);fill:var\(--chart-info\)\}/);
  assert.match(html, /dateFormat\.format\(first\)===dateFormat\.format\(last\)/);
  assert.match(html, /if\(points\.length===1\)historyChart\.querySelectorAll\("text"\)\[1\]\?\.remove\(\)/);
});

test("report theme keeps site defaults and readable custom-brand selections", () => {
  const base = { pages: [], issues: [] };
  const themed = renderHtmlReport(base);
  assert.match(themed, /--accent:var\(--coral\);--accent-text:var\(--ink\)/);
  const selectedStyle = themed.match(/\.report-nav button\[aria-selected="true"\]\{([^}]*)\}/)?.[1] ?? "";
  assert.match(selectedStyle, /background:var\(--accent\)/);
  assert.match(selectedStyle, /color:var\(--accent-text\)/);
  assert.match(selectedStyle, /border-color:transparent/);
  for (const [color, foreground] of [["#000000", "#fff"], ["#ffffff", "#000"], ["#ffff00", "#000"], ["#123456", "#fff"]]) {
    const html = renderHtmlReport({ ...base, branding: { primaryColor: color } });
    assert.ok(html.includes(`--accent:${color};--accent-text:${foreground}`));
    const branded = html.match(/\.report-nav button\[aria-selected="true"\]\{([^}]*)\}/)?.[1] ?? "";
    assert.match(branded, /border-color:var\(--i\)/, "white agency accents must keep a visible selected boundary");
  }
  const rejected = renderHtmlReport({ ...base, branding: { primaryColor: "#000000;--injected:yes" } });
  assert.doesNotMatch(rejected, /--injected:/);
  assert.match(rejected, /--accent:var\(--coral\);--accent-text:var\(--ink\)/);
});

test("duplicate groups retain peers during search, separate resolved evidence and count distinct URLs", () => {
  const html = renderHtmlReport({ startUrl: "https://example.com/", issues: [] });
  const source = html.match(/function groupDuplicates[\s\S]*?(?=function updateExpand)/)[0];
  const group = new Function(source + "\nreturn groupDuplicates")();
  const a = { url: "a", evidence: { actual: " Title ", urls: ["a", "b", "b"] } };
  const b = { url: "b", evidence: { actual: "title", urls: ["a", "b"] } };
  const old = { ...a, lifecycle: "resolved" };
  const c = { url: "c", evidence: { urls: ["e", "c", "d"] } };
  const d = { url: "d", evidence: { urls: ["c", "d", "e"] } };
  assert.deepEqual(group([a,b,old,c,d], 0).map(g=>g.rows.length), [2,2,1]);
  assert.deepEqual([...group([a], 2)[0].urls], ["a","b"]);
  assert.deepEqual(group([a,b,c,d], 3)[0].rows, [c,d]);
  assert.equal(group([c,d], 2).length, 0);
  assert.deepEqual(c.evidence.urls, ["e","c","d"]);
  assert.match(html, /id="duplicate-mode"/);
  assert.match(html, /id="duplicate-size"/);
  assert.match(html, /id="duplicate-groups"/);
  assert.match(html, /3 і більше URL/);
});

test("Issues scope ignores pagination and respects path boundaries and origins", () => {
  const html = renderHtmlReport({ startUrl: "https://example.com/", issues: [] });
  const source = html.match(/function issueScope[\s\S]*?\n  }/)[0];
  const scope = new Function(source + "\nreturn issueScope")();
  const matches = scope("/sale, /new https://a.com/pop", false);
  assert.equal(matches("https://a.com/sale?page=2"), false);
  assert.equal(matches("https://a.com/sales"), true);
  assert.equal(matches("https://a.com/pop"), false);
  assert.equal(matches("https://b.com/pop"), true);
  assert.equal(matches("https://b.com/new"), false);
  assert.deepEqual(["a","b","c"].filter(scope("", true, new Map([["a",{ix:"allowed"}],["b",{ix:"noindex"}]]))), ["a"]);
});

test("priority navigation isolates the rule and restores the entire filter state", async () => {
  const { filterScript } = await import("../packages/core/dist/report-filters.js");
  const controls = ["warning","title-length","/shop","seo","page","allowed","/old","3"].map(value=>({value}));
  const api = new Function("controls", `
    const [severity,rule,template,owner,search,scope,exclude,groupSize]=controls;
    let activeTab="new",exactIssueUrl="https://example.com/page",currentPage=4,preferGroups=false,searchTimer;
    function setActiveTab(tab){activeTab=tab}
    function render(){}
    const target={click(){},focus(){},scrollIntoView(){}};
    const document={querySelector:()=>target},byId=()=>target;
    ${filterScript}
    return {snapshot, openPriority, restore:()=>applySnapshot(savedFilters)};
  `)(controls);
  const original = api.snapshot();
  api.openPriority("duplicate-title");
  assert.deepEqual(api.snapshot(), {
    values:["","duplicate-title","","","","","","0"],
    activeTab:"",exactIssueUrl:null,currentPage:1,preferGroups:true,
  });
  api.restore();
  assert.deepEqual(api.snapshot(), original);
});

test("report icons and motion are embedded and respect reduced motion", async () => {
  const { icons } = await import("../packages/core/dist/report-icons.js");
  const html = renderHtmlReport({ pages: [], issues: [] });
  assert.equal(Object.keys(icons).length, 24);
  for (const path of Object.values(icons)) {
    assert.match(path, /^[MLCZ0-9 ,.|-]+$/);
    assert.ok(html.includes(path));
  }
  assert.match(html, /prefers-reduced-motion:no-preference/);
  assert.match(html, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(html, /"aria-hidden":true/);
});

test("report counts follow English and Ukrainian plural rules after a language switch", async () => {
  const { REPORT_COPY } = await import("../packages/core/dist/report-i18n.js");
  const html = renderHtmlReport({ pages: [], issues: [] });
  const source = html.match(/const ukPlural=[\s\S]*?(?=const pageCopy=)/)[0];
  const api = new Function("messages", `
    let locale="en";
    const copy=()=>messages[locale],number=String;
    ${source}
    return { counted, resultSummary, switchToUk(){locale="uk"} };
  `)(REPORT_COPY);
  assert.equal(api.counted(1, "warning"), "1 warning");
  assert.equal(api.counted(3, "error"), "3 errors");
  assert.equal(api.resultSummary(1, 1, "page"), "1 of 1 page");
  api.switchToUk();
  for (const [n, word] of [[0,"помилок"],[1,"помилка"],[3,"помилки"],[5,"помилок"],[11,"помилок"],[12,"помилок"],[14,"помилок"],[21,"помилка"],[22,"помилки"]]) {
    assert.equal(api.counted(n, "error"), n + " " + word);
  }
  assert.equal(api.resultSummary(2, 3, "issue"), "Проблеми · 2 з 3");
  assert.equal(api.counted(5, "warning"), "5 попереджень");
  assert.equal(api.counted(4, "metric"), "4 показники");
});
