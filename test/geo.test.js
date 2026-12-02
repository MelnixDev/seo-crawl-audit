import test from 'node:test';
import assert from 'node:assert/strict';
import { scanGeo, inspectGeoHtml, GEO_BOTS } from '../packages/core/dist/index.js';
import { parseRobots, isAllowedByRobots } from '../packages/core/dist/robots.js';
const find = (page,id) => page.checks.find(c=>c.id===id);
const html = '<html><head><link rel="canonical" href="/article"><meta name="author" content="Author"></head><body><main><h1>Article</h1><p>Useful content</p><cite>Original source</cite></main></body></html>';
test('GEO distinguishes semantic content and attribution from requirements',()=>{
 const p=inspectGeoHtml('https://example.com/article',html);
 assert.equal(find(p,'geo-main-content').status,'pass');
 assert.equal(find(p,'geo-author').status,'pass');
 assert.equal(find(p,'geo-source').status,'pass');
 assert.equal(find(p,'geo-canonical').evidence.resolved,'https://example.com/article');
 assert.equal(find(p,'geo-structured-data').status,'recommendation');
});
test('GEO excludes hidden text and does not invent a minimum word requirement',()=>{
 const p=inspectGeoHtml('https://example.com/','<main hidden>Hidden words</main><nav>Menu</nav>');
 assert.equal(find(p,'geo-main-content').status,'recommendation');
 const q=inspectGeoHtml('https://example.com/','<main><p>A short quote.</p></main>');
 assert.equal(find(q,'geo-main-content').status,'pass');
});
test('GEO preserves agent-specific snippet evidence and data-nosnippet',()=>{
 const p=inspectGeoHtml('https://example.com/','<meta name="googlebot" content="none,max-snippet:0"><main data-nosnippet>Words</main>',200,{'x-robots-tag':'bingbot: nosnippet'});
 assert.equal(find(p,'geo-snippet-directives').evidence.restrictions.length,2);
 assert.equal(find(p,'geo-snippet-directives').evidence.dataNosnippetRegions,1);
});
test('GEO does not audit challenge metadata as real content',()=>{
 const p=inspectGeoHtml('https://example.com/','<title>Just a moment...</title><main>Please wait</main>');
 assert.equal(find(p,'geo-challenge').status,'warning');
 assert.equal(find(p,'geo-content').status,'unknown');
 assert.equal(find(p,'geo-author'),undefined);
});
test('GEO separates malformed JSON, untyped JSON, microdata and vocabulary validation',()=>{
 const bad=inspectGeoHtml('https://example.com/','<script type="application/ld+json">{bad}</script>');
 assert.equal(find(bad,'geo-structured-data').status,'warning');
 const untyped=inspectGeoHtml('https://example.com/','<script type="application/ld+json">{}</script>');
 assert.equal(find(untyped,'geo-structured-data-shape').status,'recommendation');
 const micro=inspectGeoHtml('https://example.com/','<main itemscope itemtype="https://schema.org/Article"><span itemprop="author">A</span></main>');
 assert.equal(find(micro,'geo-structured-data').evidence.microdataScopes,1);
 assert.equal(find(micro,'geo-structured-data').evidence.schemaValidated,false);
});
test('robots uses longest agent match and merges equal specificity groups',()=>{
 const rules=parseRobots('User-agent: Googlebot\nDisallow: /\nUser-agent: Googlebot-News\nAllow: /news\nUser-agent: Googlebot-News\nDisallow: /private','Googlebot-News');
 assert.equal(isAllowedByRobots('https://example.com/news', {rules}),true);
 assert.equal(isAllowedByRobots('https://example.com/private', {rules}),false);
});
test('empty disallow closes a group and does not leak another bot policy',()=>{
 const body='User-agent: Googlebot\nDisallow:\nUser-agent: GPTBot\nDisallow: /';
 assert.equal(isAllowedByRobots('https://example.com/',{rules:parseRobots(body,'Googlebot')}),true);
 assert.equal(isAllowedByRobots('https://example.com/',{rules:parseRobots(body,'GPTBot')}),false);
});
function fixture(robots='User-agent: *\nAllow: /', fileStatus=404){
 const calls=[];
 const fetch=async input=>{
  const u=String(input);calls.push(u);
  if(u.endsWith('/robots.txt'))return new Response(robots,{headers:{'content-type':'text/plain'}});
  if(/\/llms(?:-full)?\.txt$/.test(u))return new Response(fileStatus===200?'# Example\nOptional guidance':'Missing',{status:fileStatus,headers:{'content-type':'text/plain'}});
  return new Response(html,{headers:{'content-type':'text/html'}});
 };return {fetch,calls};
}
test('GEO scan checks each bot but never sends an impersonated user agent',async()=>{
 const f=fixture('User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /');
 const report=await scanGeo(['https://example.com/article'],{fetch:f.fetch,delay:0});
 const bots=report.pages[0].checks.filter(c=>c.id==='geo-robots');
 assert.equal(bots.length,GEO_BOTS.length);
 assert.equal(bots.find(c=>c.evidence.bot==='GPTBot').evidence.allowed,false);
 assert.equal(bots.find(c=>c.evidence.bot==='OAI-SearchBot').evidence.allowed,true);
 assert.equal(report.aiFiles[0].checks[0].status,'recommendation');
 assert.equal(report.aiFiles[0].checks[0].evidence.required,false);
 assert.equal(f.calls.length,4);
});
test('optional AI files are checked for plausible text, never followed as instructions',async()=>{
 const f=fixture(undefined,200);
 const report=await scanGeo(['https://example.com/article'],{fetch:f.fetch,delay:0});
 assert.equal(report.aiFiles[0].checks[0].status,'pass');
 const fake=await scanGeo(['https://example.com/article'],{fetch:async input=>String(input).endsWith('/robots.txt')?new Response('User-agent: *\nAllow: /'):new Response(html,{headers:{'content-type':'text/html'}}),delay:0});
 assert.equal(fake.aiFiles[0].checks[0].status,'unknown');
});
test('scanner obeys its own robots restrictions',async()=>{
 const f=fixture('User-agent: *\nDisallow: /');
 const report=await scanGeo(['https://example.com/article'],{fetch:f.fetch,delay:0});
 assert.equal(f.calls.length,1);
 assert.equal(report.pages[0].httpStatus,null);
 assert.equal(find(report.pages[0],'geo-content').status,'unknown');
});
test('unavailable robots yields unknown instead of allowing an unverified fetch',async()=>{
 const report=await scanGeo(['https://example.com/article'],{fetch:async()=>new Response('Unavailable',{status:503}),delay:0});
 assert.equal(find(report.pages[0],'geo-robots').status,'unknown');
 assert.equal(report.pages[0].httpStatus,null);
});
test('GEO rejects unbounded/mixed-origin targets and blocks cross-origin redirects',async()=>{
 await assert.rejects(scanGeo([]),/1–100/);
 await assert.rejects(scanGeo(['https://example.com/','https://other.example/']),/same-origin/);
 await assert.rejects(scanGeo(['https://user:pass@example.com/']),/credentials/);
 const calls=[];
 const report=await scanGeo(['https://example.com/article'],{delay:0,checkAiFiles:false,fetch:async input=>{
  calls.push(String(input));
  return String(input).endsWith('/robots.txt')?new Response('User-agent: *\nAllow: /'):new Response(null,{status:302,headers:{location:'https://other.example/private'}});
 }});
 assert.equal(calls.length,2);
 assert.equal(find(report.pages[0],'geo-request').status,'unknown');
});

test('GEO catches invalid structured entity property shapes',()=>{
 const p=inspectGeoHtml('https://example.com/','<script type="application/ld+json">{"@type":7,"@id":true,"author":42}</script>');
 assert.equal(find(p,'geo-structured-data').status,'warning');
 assert.equal(find(p,'geo-structured-data').evidence.shapeErrors.length,3);
});

test('passive Cloudflare challenge-platform script alone is not a blocked page',()=>{
 const p=inspectGeoHtml('https://example.com/', '<main>Real page</main><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script>');
 assert.equal(find(p,'geo-challenge').status,'pass');
 assert.equal(find(p,'geo-main-content').status,'pass');
});

test('GEO resolves canonical declarations using the first valid document base',()=>{
 const p=inspectGeoHtml('https://example.com/article','<base href="/section/"><link rel="canonical" href="entry">');
 assert.equal(find(p,'geo-canonical').evidence.resolved,'https://example.com/section/entry');
 const q=inspectGeoHtml('https://example.com/article','<base href="javascript:alert(1)"><link rel="canonical" href="entry">');
 assert.equal(find(q,'geo-canonical').evidence.resolved,'https://example.com/entry');
});

test('HTML fallback at robots.txt is unknown, never proof that every bot is allowed',async()=>{
 let calls=0;
 const report=await scanGeo(['https://example.com/article'],{delay:0,fetch:async()=>{calls++;return new Response('<!doctype html><html><title>Just a moment...</title></html>',{headers:{'content-type':'text/html'}});}});
 assert.equal(calls,1);
 assert.equal(report.pages[0].httpStatus,null);
 assert.equal(find(report.pages[0],'geo-robots').status,'unknown');
 assert.equal(find(report.pages[0],'geo-robots').evidence.allowed,null);
});
