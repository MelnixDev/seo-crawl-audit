const ANALYTICS_HOSTS = [
  "google-analytics.com", "analytics.google.com", "googletagmanager.com", "googleadservices.com", "doubleclick.net",
  "bat.bing.com", "clarity.ms", "hotjar.io", "static.hotjar.com", "script.hotjar.com",
  "vars.hotjar.com", "cdn.mouseflow.com", "api.mouseflow.com", "d10lpsik1i8c69.cloudfront.net",
  "cdn.segment.com", "api.segment.io", "api.segment.com", "cdn.rudderlabs.com",
  "cdn.mxpnl.com", "api.mixpanel.com", "api-js.mixpanel.com", "api-eu.mixpanel.com",
  "cdn.amplitude.com", "api.amplitude.com", "api2.amplitude.com",
  "api.eu.amplitude.com", "cdn.eu.amplitude.com",
  "heapanalytics.com", "heap-api.com", "cdn.heap.io", "edge.fullstory.com", "rs.fullstory.com",
  "rs2.fullstory.com", "i.posthog.com",
  "cdn.usefathom.com", "scripts.simpleanalyticscdn.com", "queue.simpleanalyticscdn.com",
  "analytics.ahrefs.com", "static.cloudflareinsights.com", "cloudflareinsights.com",
  "mc.yandex.ru", "mc.yandex.com", "mc.yandex.by", "mc.yandex.kz",
  "analytics.tiktok.com", "snap.licdn.com", "px.ads.linkedin.com", "p.adsymptotic.com",
  "sc-static.net", "tr.snapchat.com", "ct.pinterest.com", "analytics.twitter.com",
  "static.ads-twitter.com", "ads-twitter.com", "omtrdc.net", "2o7.net",
  "js-agent.newrelic.com", "nr-data.net", "browser.sentry-cdn.com", "browser-intake-datadoghq.com",
  "browser-intake-datadoghq.eu", "stats.wp.com", "pixel.wp.com",
];

/**
 * Chromium resolves dedicated analytics hosts to no address, including when
 * Playwright does not re-run request routing on a redirected hop.
 */
export const analyticsHostResolverRules = ANALYTICS_HOSTS
  .flatMap(host => [host, `*.${host}`, `${host}.`, `*.${host}.`].map(pattern => `MAP ${pattern} ~NOTFOUND`))
  .join(", ");

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function isAnalyticsRequest(input: string): boolean {
  const url = new URL(input);
  const host = url.hostname.replace(/\.$/u, "");
  const path = url.pathname;
  return ANALYTICS_HOSTS.some(domain => hostMatches(host, domain))
    || (/^\/(?:[^/]+\/)*(?:matomo|piwik)\.(?:js|php)$/iu).test(path)
    || (/^\/(?:cdn-cgi\/(?:rum(?:\/|$)|zaraz\/)|_vercel\/(?:insights|speed-insights)(?:\/|$))/u).test(path)
    || (hostMatches(host, "facebook.com") && /^\/(?:tr|privacy_sandbox\/pixel)(?:\/|$)/u.test(path))
    || (hostMatches(host, "connect.facebook.net") && /\/fbevents\.js$/u.test(path))
    || (hostMatches(host, "google.com") && /^\/(?:pagead|ccm\/collect)(?:\/|$)/u.test(path))
    || (hostMatches(host, "pinterest.com") && /\/ct\.js$/u.test(path))
    || (hostMatches(host, "plausible.io") && /^\/(?:js\/|api\/event$)/u.test(path))
    || (hostMatches(host, "umami.is") && /^\/(?:script\.js$|api\/send$)/u.test(path))
    || (hostMatches(host, "fullstory.com") && /^\/s\/fs\.js$/u.test(path))
    || (hostMatches(host, "app.posthog.com") && /^\/(?:e|capture|decide|batch|static\/array\.js)(?:\/|$)/u.test(path))
    || (hostMatches(host, "yastatic.net") && /\/metrika\//u.test(path))
    || /(?:^|\.)ingest\.(?:us\.|de\.)?sentry\.io$/u.test(host);
}
