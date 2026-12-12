import test from "node:test";
import assert from "node:assert/strict";
import { audit } from "../packages/core/dist/index.js";
import { createBaseline } from "../packages/core/dist/baseline.js";

test("site and page rules use normalized crawl evidence", () => {
  const snapshot = createBaseline({
    startUrl: "https://example.com/",
    robots: { url: "https://example.com/robots.txt", status: 200, sha256: "same", error: null },
    sitemap: {
      url: "https://example.com/sitemap.xml",
      urls: ["https://example.com/", "https://example.com/broken"],
      sitemapCount: 1,
      truncated: false,
    },
    options: { maxPages: 3 },
    pages: [
      {
        url: "https://example.com/",
        finalUrl: "https://example.com/",
        status: 200,
        title: "Shared example title",
        description: "A shared description that is deliberately long enough for the normal range in this fixture.",
        canonical: "https://example.com/broken",
        h1Count: 1,
        lang: "not_a_language",
        wordCount: 300,
        contentHash: "same-content",
        internalLinks: ["https://example.com/broken"],
        jsonLd: [{ valid: false, error: "Unexpected token" }],
        openGraph: { title: "Title", description: "Description", image: "https://example.com/image.jpg" },
        twitter: { card: "summary", title: "Title", description: "Description", image: "https://example.com/image.jpg" },
      },
      {
        url: "https://example.com/other",
        finalUrl: "https://example.com/other",
        status: 200,
        title: "Shared example title",
        description: "A shared description that is deliberately long enough for the normal range in this fixture.",
        canonical: null,
        canonicalRaw: "http://[invalid",
        h1Count: 1,
        wordCount: 300,
        contentHash: "same-content",
      },
      {
        url: "https://example.com/broken",
        finalUrl: "https://example.com/broken",
        status: 500,
        title: "Broken destination",
        description: "A valid description for a broken destination page that still has parsed HTML metadata.",
        canonical: "https://example.com/broken",
        h1Count: 1,
        xRobotsTag: "noindex",
        wordCount: 300,
      },
    ],
  });
  const issues = audit(snapshot, {
    enabledRules: [
      "broken-internal-link",
      "canonical-target-error",
      "duplicate-title",
      "duplicate-description",
      "duplicate-content",
      "invalid-canonical",
      "invalid-language",
      "malformed-json-ld",
      "http-error",
      "x-robots-noindex",
      "noindex-in-sitemap",
    ],
  });
  const rules = new Set(issues.map((issue) => issue.ruleId));

  for (const expected of [
    "broken-internal-link",
    "canonical-target-error",
    "duplicate-title",
    "duplicate-description",
    "duplicate-content",
    "invalid-canonical",
    "invalid-language",
    "malformed-json-ld",
    "http-error",
    "x-robots-noindex",
    "noindex-in-sitemap",
  ]) assert.equal(rules.has(expected), true, expected);
  assert.equal(issues.every((issue) => issue.owner && issue.remediation && issue.documentationUrl && issue.fingerprint), true);
});

test("configured sitemap failures become a site-level issue", () => {
  const snapshot = createBaseline({
    startUrl: "https://example.com/",
    robots: { url: "https://example.com/robots.txt", status: 200, sha256: "same", error: null },
    sitemap: { url: "https://example.com/sitemap.xml", urls: [], sitemapCount: 0, truncated: false, error: "HTTP 503" },
    options: { maxPages: 1 },
    pages: [],
  });
  const [issue] = audit(snapshot, { enabledRules: ["sitemap-unavailable"] });
  assert.equal(issue.scope, "site");
  assert.equal(issue.severity, "error");
});

import { validateConfig, diff } from "../packages/core/dist/index.js";
const policy = { faq:true, required:{ BlogPosting:["headline","author"], Offer:["price"] } };
function structured(value, config = policy) {
  return createBaseline({startUrl:"https://site.test/",options:validateConfig({structuredData:config}),
    pages:[{url:"https://site.test/",status:200,jsonLd:[{valid:true,value},{valid:false,error:"syntax"}]}]});
}
const structuredFindings = s => audit(s).filter(i=>["invalid-faq-structure","structured-field-missing"].includes(i.rule));
test("FAQ shape and field policy have distinct paths, independent of JSON syntax",()=>{
  const data = {"@graph":[{"@type":"FAQPage",mainEntity:[{"@type":"Question",name:" ",acceptedAnswer:[{"@type":"Answer",text:42}]},{}]},
    {"@type":["Article","BlogPosting"],headline:"ok",author:[],offers:{"@type":"Offer"}}]};
  const snapshot = structured(data);
  assert.deepEqual(structuredFindings(snapshot).map(i=>i.after.path).sort(),[
    "jsonLd[0].@graph[0].mainEntity[0].acceptedAnswer[0].text",
    "jsonLd[0].@graph[0].mainEntity[0].name","jsonLd[0].@graph[0].mainEntity[1]",
    "jsonLd[0].@graph[1].author","jsonLd[0].@graph[1].offers.price"
  ]);
  assert.equal(audit(snapshot).filter(i=>i.rule==="malformed-json-ld").length,1);
  assert.deepEqual(structuredFindings(structured(data,{})),[]);
  assert.equal(diff(structured(data,{}),snapshot).newIssues.length,0);
  assert.equal(structuredFindings(structured({"@type":"FAQPage"})).length,1);
  assert.equal(structuredFindings(structured({"@type":"FAQPage",mainEntity:{"@type":"Question",name:"Why?"}})).length,1);
});
test("valid inline answers, references, zero prices and unrelated contexts are quiet",()=>{
  assert.deepEqual(structuredFindings(structured([
    {"@type":"https://schema.org/FAQPage",mainEntity:[{"@id":"#ref"},{"@type":"Question",name:"Why?",acceptedAnswer:{"@type":"Answer",text:{"@value":"Because"}}}]},
    {"@type":"BlogPosting",headline:"ok",author:{"@id":"#author"}},
    {"@type":"Offer",price:0},{"@type":"FAQPage","@context":"https://other.example/"},null
  ])),[]);
  for(const setting of [{faq:1},{wrong:true},{required:{Article:["a","a"]}},{required:{Offer:["@type"]}}])
    assert.throws(()=>validateConfig({structuredData:setting}),/structuredData/);
});

const languages = {routes:{"/:locale/":{ua:"uk",en:"en",br:"pt-BR",blog:"en"},"/blog/:locale/":{ua:"uk"}},
  overrides:{"/en/gateway":null,"/ua/custom":"fr"},hreflang:true};
function languageIssues(rows,options=validateConfig({languages})){
  const snapshot=createBaseline({startUrl:"https://site.test/",options,pages:rows.map(([path,lang,extra])=>({
    url:"https://site.test"+path,status:200,contentType:"text/html",lang,...extra
  }))});
  return audit(snapshot).filter(i=>["route-language-mismatch","conflicting-hreflang","hreflang-language-mismatch"].includes(i.rule));
}

test("language policy handles exact overrides, regional tags, exceptions and missing lang",()=>{
  const rows=[["/ua/p","UK-ua"],["/en/gateway?x=1",null],["/ua/custom","fr-CA"],["/br/","pt-br"],["/blog/ua/page","uk"],
    ["/unknown/",null],["/blog/zz/",null],["/en/file",null,{contentType:"application/pdf"}],["/ua/redirect","en",{finalUrl:"https://site.test/en"}],
    ["/en/missing",null],["/br/wrong","pt-PT"],["/blog/ua/bad","en"]];
  assert.equal(languageIssues(rows,{}).length,0);
  assert.deepEqual(languageIssues(rows).map(i=>[i.after.path,i.after.expected,i.after.lang]),[
    ["/blog/ua/bad","uk","en"],["/br/wrong","pt-BR","pt-PT"],["/en/missing","en",null]]);
  for(const config of [{foo:1},{routes:{"/ua":{}}},{overrides:{"/":"en_US"}},{routes:{"/:locale/":{"a/b":"fr"}}},{overrides:{"bad":null}}])
    assert.throws(()=>validateConfig({languages:config}),/languages/);
});
test("alternate checks deduplicate tags and skip gateways, failed or unknown targets and x-default",()=>{
  const hreflang = [["UK","/ua/"],["uk","/ua/"],["uk","/en/"],["x-default","/en/"],["fr","/en/gateway"],
    ["en-GB","/en/"],["fr-CA","/fr/"],["pl","/404"],["de","/absent"],["bad_tag","/en/"]]
    .map(([lang,path])=>({lang,url:"https://site.test"+path}));
  const findings=languageIssues([["/","en",{hreflang}],["/ua/","uk-UA"],["/en/","en"],["/fr/","fr-FR"],["/en/gateway","en"],["/404","en",{status:404}]]);
  assert.deepEqual(findings.map(i=>i.rule).sort(),["conflicting-hreflang","hreflang-language-mismatch","hreflang-language-mismatch"]);
  assert.deepEqual(findings.find(i=>i.rule==="conflicting-hreflang").after.urls,["https://site.test/en/","https://site.test/ua/"]);
});
