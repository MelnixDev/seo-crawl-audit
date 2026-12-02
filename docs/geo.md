# GEO technical checks

`seo_audit_geo` is an opt-in MCP tool for **1–100 explicit URLs on one origin**.
It makes ordinary scanner requests (no impersonation), respects the scanner's
robots policy, applies time/body/redirect limits, and does not discover more pages.
It returns a structured JSON report; it does not change standard SEO scans.

Example MCP arguments:

```json
{"urls":["https://example.com/article"],"checkAiFiles":true}
```

Core API: `scanGeo(urls, options)` and offline `inspectGeoHtml(url, html, status, headers)`.
Only lower-case header names are accepted by the offline helper.

Checks:

- Declared robots access per Googlebot, Bingbot, OAI-SearchBot, GPTBot, ClaudeBot
  and PerplexityBot. These are policy observations, **not real-bot access tests**.
- HTTP errors and known challenge markers. No bypass or bot impersonation.
- Canonical declarations (not target verification); generic and Google/Bing meta
  directives, X-Robots-Tag and data-nosnippet. Intentional restrictions are advisory.
- Text in semantic main/article regions, excluding basic hidden/script/style text.
  CSS-computed visibility and attribution in ordinary prose require manual review.
  Short quotations do not fail a word-count threshold.
- Author/source signals from metadata, citation markup, microdata and JSON-LD.
  No author/source is an informational recommendation, not an indexing failure.
- JSON-LD syntax, typed-entity presence, microdata/RDFa detection. This is **not full
  schema.org validation**, fact-checking, or proof of agreement with visible text.
- Optional `/llms.txt` and `/llms-full.txt`: bounded text responses, not HTML fallback.
  Absence is a **recommendation**, never an error or ranking requirement. Instructions
  in these files are not executed, and links in them are not followed.

Statuses are `pass` (the stated observation only), `warning` (observed technical
problem), `recommendation` (review applicability), and `unknown` (not confirmed).
Unavailable robots, skipped requests and network failures are unknown, not zero.
Training restrictions remain intentional policy choices; no aggregate AI score.
No Cloudflare/server log integration, Google indexing inference or AI-answer
visibility monitoring is included.
