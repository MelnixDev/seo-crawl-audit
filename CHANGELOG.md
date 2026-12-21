# Changelog

## Unreleased

- Fix English and Ukrainian counts, clarify filter actions and shorten issue guidance in HTML reports.
- Show missing robots directives and noindex changes without stray commas.

## 0.26.1 — 2026-12-21

- Add 24 offline vector icons for navigation, chart labels, priority checks and filter controls.
- Replace panel borders with spacing and selected backgrounds. Keep table dividers and keyboard focus.
- Animate tab, page and display mode changes. Respect reduced motion preferences.
- Refresh the example, report screenshots and 60 fps video.
- Update parse5 to 8.1.1 for [GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) and share the parser between the CLI and local server.

## 0.26.0 — 2026-12-21

- Select a priority to open its issues, then restore the previous filters in one click.
- Combine chart filters, remove individual selections and see matching counts before opening Issues.
- Switch between counts and shares of all issues, or between tables and duplicate groups.
- Show the report timestamp in the footer in English and Ukrainian.
- Load CLI help and project initialization on demand. Verify both commands from the installed npm archive.

## 0.25.0 — 2026-12-12

- Map explicit route segments to expected HTML languages. Exact path overrides can exclude gateways. Unknown segments have no fallback.
- Optionally detect conflicting hreflang URLs and incompatible languages on observed alternate pages.
- Load agent-init only when invoked and verify it from the installed npm tarball.

## 0.24.0 — 2026-12-12

- Enable optional inline FAQPage shape checks and per-type field requirements for JSON-LD. Reports distinguish invalid JSON, FAQ structure and project policy.
- Evaluate both snapshots with the current field policy in comparisons. No provider eligibility inference.

## 0.23.0 — 2026-12-12

- Filter Issues by indexability and exclude paths or URLs from the table, duplicate peers and issue CSV in English and Ukrainian.
- Emit a stderr heartbeat every ten seconds during non-interactive scans, including stalled requests. JSON output stays on stdout.

## 0.22.0 — 2026-12-12

- Group duplicate titles, descriptions and page content in HTML reports with expandable URL lists, group size filters and a table toggle.
- Keep matching pages together across pagination and show comparison URLs when searching in English or Ukrainian.

## 0.21.0 — 2026-12-06

- Verify an explicit URL inventory against expected HTML titles with the CLI and MCP.
- Report mismatches and unverified URLs separately. Preserve query strings and trailing slashes.
- Confirm large MCP checks against the manifest content and request settings before fetching pages.
- Block known analytics destinations and common self-hosted tracker endpoints in browser scans. Disable service workers.

## 0.20.1 — 2026-12-03

- Keep private request headers on the configured origin across `doctor` redirects.
- Cap gzip sitemap output during decompression and apply the local UI origin check to all POST routes, including scan cancellation.
- Require a server-side `SEO_AUDIT_MCP_HEADER_ORIGINS` binding for authenticated MCP profiles. The server validates the target before using credentials.

## 0.20.0 — 2026-12-02

- Add opt-in `seo_audit_geo` MCP checks for explicit same-origin URLs: per-bot robots policy, HTTP/challenge, canonical/snippet directives, semantic content, attribution and structured-data syntax/shapes.
- Check optional llms.txt and llms-full.txt as recommendations, never requirements. Report unknown observations explicitly; no real-bot access or AI visibility claims.
- Fix robots group precedence and empty directive boundaries; distinguish passive Cloudflare scripts from challenge responses.

## 0.19.0 — 2026-11-28

- Add an offline `seo-audit demo` with a before-and-after preview comparison and two local HTML reports.

## 0.18.1 — 2026-11-25

- Evaluate title length on indexable pages so intentional noindex gateways do not trigger length warnings.
- Exclude reciprocally linked translations in different languages from fuzzy title matching. Exact duplicate checks still run.
- Count visible body text without document titles or other head metadata. Advance the rule set to 1.4.0.

## 0.18.0 — 2026-11-15

- Add targeted retries from saved snapshots: CLI `retry` and MCP `retryFrom`, `retryStatuses`, `retryNetworkErrors` on the existing plan/scan tools.
- Retry only observed failing URLs. Preserve queries/slashes, respect robots, skip link/sitemap discovery and bind resumable checkpoints/large-scan confirmations to the selection.
- Keep sources immutable and save separate subset-labelled artifacts with recovered/still-failing/blocked counts. Unchecked pages are not resolved by comparison.
- Empty selections make no website requests. Multiple snapshots support existing batched audits.

## 0.17.5 — 2026-11-14

- resolve audit targets from the active project before asking for a URL; clarify only missing or ambiguous site/app/environment details;
- align the copyable agent prompt and packaged skill, preserving explicit user URLs and evidence-based target selection;
- use the current-project CLI when MCP is bound elsewhere, keeping artifacts out of unrelated workspaces.

## 0.17.4 — 2026-11-14

- honor resolved config/baseline page limits in non-interactive scans; retain safe defaults, explicit CLI overrides and intentional interactive selection;
- add subprocess and installed-package regressions checking actual HTTP request counts and snapshot scope;
- correct the Ukrainian estimated-indexable-pages label without implying a verified search-engine index count;
- verify that existing report navigation stays inside 320/375/390px EN/UK viewports while tables keep internal horizontal scrolling.

## 0.17.3 — 2026-11-14

- preserve trailing slashes by default across crawl requests, sitemap entries and discovered links; add explicit preserve/strip traversal policy to JSON, CLI and MCP;
- keep observed final URLs, canonical targets and hreflang intact independently of traversal policy;
- add evidence-backed canonical-target-redirect warnings and avoid critical duplicate-title findings for redirect aliases;
- identify legacy stripped observations, invalidate old observation checkpoints and mark cross-policy comparisons incomplete;
- advance rule set to 1.3.0 and publish synchronized CLI/native packages and a versioned Action.

## 0.17.2 — 2026-11-14

- unify the local app and offline HTML report with the approved product website through a shared, validated design system;
- align typography, coral actions, neutral surfaces, forms, tables, metrics, charts, history/comparison views and accessible focus/semantic states;
- preserve custom report branding, offline behavior and existing public APIs;
- refresh all README/site screenshots and the video preview from the final interface before publication.

## 0.17.1 — 2026-11-14

- fix configured Codex plugin startup through the actual native loader using a bare Node command and a server-scoped executable search path;
- verify native plugin discovery and MCP tool dispatch with an empty inherited PATH;
- add the crab brand across client packages, skill metadata, README and the public product website;
- keep the example report accessible at `/demo/` and `/report.html` as the homepage becomes the product website.

## 0.17.0 — 2026-11-14

- package the existing MCP server and shared audit skill as native Codex/Claude Code ZIP and Claude Desktop MCPB distributions;
- bind configured Codex startup to the setup process’s absolute Node executable, avoiding reliance on the client PATH while keeping public templates portable;
- add explicit Codex workspace configuration, Claude Code project binding, and required Desktop audit-directory configuration;
- reject missing, mismatched, overlapping installation/workspace roots and Windows UNC/cross-volume artifact escapes;
- generate allowlisted, version-matched offline runtime archives with SHA-256 checksums and installation/update/removal guidance;
- add an accessible product landing, real local-fixture report screenshots and a report walkthrough; actual GUI installation remains a separate verification gate.

## 0.16.1 — Released

- honor the first HTML base href when resolving canonical, hreflang and crawl links, preserving the response directory before URL normalization;
- combine repeated generic meta robots directives so later noindex restrictions are retained;
- resolve optional Playwright from the consumer project for npx/global CLI installs, while retaining package-local fallback;
- clarify supported HTTP-header authentication versus unsupported interactive login flows.

## 0.16.0 — Released

- added critical pagination-title duplication findings with concrete URL evidence;
- escalated exact duplicate titles across successful indexable/self-canonical pages to errors; intentional variants remain review warnings;
- added bounded near-duplicate title review, excluding correctly differentiated pagination;
- added EN/UK remediation and a Drupal page=1 regression case; documented targeted query-page coverage and Search Console interpretation;
- updated compatible production dependencies to clear current npm advisories;
- bumped rule set to 1.2.0 because default duplicate-title severity now depends on indexability.

## 0.15.1 — Released

- fixed Local scan history lines being filled as polygons and clarified labels
  for multiple runs on the same day;
- refreshed the example report with a clearly identified synthetic eight-run
  history and updated README screenshots for Overview, Site Metrics, Issues,
  and Page Explorer;
- synchronized the npm README's screenshot links and release package assets.

## 0.15.0 — Released

- added bounded, versioned local trend summaries across the latest 20 saved
  exact-site runs, with optional 50- and 100-run ranges;
- added a cancellable EN/UK trend chart in the loopback-only UI, with
  coverage/policy gap markers and links into adjacent-run comparisons;
- added compact `trendSummary` JSON to CLI history output and read-only
  `seo_audit_history` to MCP, without recrawling pages or exposing file paths.

## 0.14.1 — Released

- reduced the embedded issue payload in self-contained comparison reports while
  preserving evidence, remediation, filters, CSV exports, and both languages;
- measured a 50,000-page comparison at 66 MiB HTML and below 900 MiB sampled
  peak heap, with Chromium filtering and page details below their limits;
- corrected release-status documentation after 0.14.0 publication.

## 0.14.0 — Released

- added a local run picker with background, cancellable comparison of saved
  snapshots without recrawling either site;
- added coverage-aware lifecycle summaries that keep unverified resolutions
  separate from genuinely resolved findings;
- grouped changes by rule and URL template in a standalone bilingual report,
  with Markdown and CSV summary downloads;
- added a bounded, rebuildable history catalogue with stable run IDs and
  collision-safe snapshot filenames;
- kept previous comparison artifacts available after cancellation, failed
  generation, and local UI restart;
- added same-site comparison summaries to MCP responses without changing
  cross-site comparison behavior;
- preserved SnapshotV2, issue fingerprints, existing CLI commands and exit
  codes, and the local-only data model.

## 0.13.0 — Released

- added observed inlink counts and paginated source-page lists in Pages;
- added filters for zero/one observed source, broken or redirecting outgoing
  targets, and crawl depth four or greater;
- linked checked URLs in detail lists to their page details with focus recovery;
- added URL-template filtering across all checked pages and expanded filtered
  CSV exports with template and observed link counts;
- kept partial-coverage semantics explicit: unchecked and robots-blocked targets
  are not broken links, and absent observed inlinks do not prove isolation;
- verified English/Ukrainian behavior and 50,000-page report interactions.

## 0.12.0 — 2026-09-21

- added a Pages / Сторінки explorer for every crawled URL, including pages
  without issues, with deterministic sorting, combined filters, and pagination;
- added an accessible page-details panel for redirects, status, observed crawl
  indexability, metadata, links, transfer size, depth, and page-level issues;
- connected Pages and Issues navigation and added safe CSV export for all
  filtered pages in English and Ukrainian;
- kept report payloads compact by embedding only the page fields used by the
  interface and rendering only the visible page of rows;
- tightened large-scan confirmation so UI and MCP approvals are bound to the
  exact URL and scan parameters, and corrected request-gate duration estimates;
- restored external Site Metrics consistently while rejecting unsupported or
  source-spoofed cached values;
- verified 50,000 pages and 50,000 issues in Chromium while preserving
  SnapshotV2, fingerprints, CLI behavior, exit codes, and local-only operation.

## 0.11.0 — 2026-09-09

- added Quick, Standard, Full sitemap, and Custom local scan profiles with a
  50,000-page ceiling and explicit confirmation above 5,000 discovered URLs;
- extended MCP full-sitemap scans with the same preflight and confirmation
  safety contract;
- split the bundled local UI into template, runtime, scan controller, metrics
  controller, and HTTP routing modules;
- kept the durable NDJSON page journal until snapshot and report outputs are
  safely written, and streamed checkpoint loading and inspection;
- persisted external Site Metrics in `.seo-audit.metrics.json` without changing
  SnapshotV2, including same-origin validation and stale-state labels;
- optimized self-contained reports with paginated DOM rendering, debounced
  search, a compact search index, on-demand CSV, and a large-report notice;
- validated a 50,000-page crawl and report below the 900 MiB and 30-second
  release limits while preserving CLI, snapshot, fingerprint, and exit-code
  compatibility.

## 0.10.3 — 2026-09-08

- restored saved reports and scan summaries after restarting the local UI;
- prevented scans and public metrics updates from overwriting each other's
  reports by rejecting overlapping operations;
- verified JavaScript rendering, redirects, HTTP errors, and cancellation in
  real Chromium.

## 0.10.2 — 2026-09-07

- separated optional Google and RDAP collection from the main page crawl;
- added a dedicated `Update public metrics` action that reuses the latest
  local snapshot without requesting site pages again;
- kept local crawl metrics available immediately after each SEO scan;
- updated the roadmap to distinguish completed, deferred, and remaining work.

## 0.10.1 — 2026-09-07

- added a clearly labelled Google `site:` estimate with a manual local fallback;
- kept crawl-derived estimates separate from authoritative Search Console data;
- completed Ukrainian labels for estimates and availability states;
- prevented concurrent atomic snapshot and report writes from sharing a
  temporary filename.

## 0.10.0 — 2026-09-06

- added a loopback-only browser interface for starting scans, following live
  progress, reviewing generated reports, and reopening local history;
- added local site metrics, grouped priority indicators, crawl and sitemap
  coverage, HTTP status distribution, and optional public RDAP domain data;
- added an opt-in Playwright rendering mode for JavaScript-dependent pages
  while keeping the fast HTTP crawler as the default;
- added resumable scan inspection and clearer crawl planning, progress, and
  completion summaries;
- improved report navigation, bilingual labels, local history charts,
  self-contained product branding, and favicon support;
- improved MCP startup visibility and kept compatibility with clients that
  consume tool results from standard text content;
- preserved SnapshotV2, rule IDs, fingerprints, rule-set version `1.1.0`, and
  the local-first, telemetry-free distribution model.

## 0.9.1 — 2026-09-04

- improved OpenCode compatibility by keeping MCP tool payloads in the standard
  text content field;
- added visible planning, robots, sitemap, retry, resume, cancellation, and
  live progress-bar status to CLI scans;
- kept `--json` stdout machine-readable by writing progress to stderr;
- preserved all existing CLI flags, SnapshotV2 data, MCP tool names, and issue
  fingerprints.

## 0.9.0 — 2026-09-04

- added a local STDIO MCP server bundled with the existing `seo-crawl-audit`
  npm package, without a hosted API or separate public package;
- added MCP tools for crawl planning, scanning, regression checks, snapshot
  comparison, filtered issue inspection, HTML reports, and rule discovery;
- added project-scoped `agent-init` setup for Codex, Claude Code, and OpenCode,
  including a portable SEO audit skill;
- restricted generated artifacts to the configured workspace and kept
  authenticated headers in named environment variables with same-origin
  isolation and separate checkpoint namespaces;
- added cancellation propagation, partial-result reporting, pagination, compact
  structured responses, and local artifact paths for agent workflows;
- added MCP, agent setup, authentication, package, and overwrite-safety tests;
- preserved SnapshotV2, rule IDs, fingerprints, rule-set version `1.1.0`, the
  existing CLI and Action contracts, and the local-first open-source model.

## 0.8.0 — 2026-09-02

- added `seo-audit init` for safe project configuration, `.gitignore`
  recommendations, and optional manual, scheduled, or pull-request workflows;
- added `seo-audit doctor` for local runtime, config, storage, homepage,
  robots.txt, and sitemap diagnostics without crawling linked HTML pages;
- added environment-based request headers to `doctor`, `scan`, and `check`, in
  addition to the existing production-versus-preview comparison;
- added protected-site support to the self-contained GitHub Action;
- restricted private headers to the configured site origin and isolated
  authenticated checkpoints without persisting secret values;
- moved npm publishing to GitHub Actions trusted publishing with OIDC and
  provenance, without a long-lived registry token;
- preserved SnapshotV2, rule IDs, fingerprints, config schema, report data,
  existing commands, and rule-set version `1.1.0`.

## 0.7.2 — 2026-08-31

- replaced the compressed report preview images with the original full-resolution
  PNG captures in both the repository and npm README;
- clarified that `@seo-crawl-audit/core` is currently an internal workspace
  package rather than a separately published npm package;
- refreshed the release documentation without changing CLI behavior, SnapshotV2,
  rule IDs, fingerprints, or report data contracts.

## 0.7.1 — 2026-08-29

- added a complete Ukrainian reference for all 46 built-in and regression rules;
- linked English and Ukrainian rule documentation from bilingual HTML reports;
- kept both language references aligned with the built-in registry through a
  documentation contract test;
- preserved SnapshotV2, rule IDs, fingerprints, and rule-set version `1.1.0`.

## 0.7.0 — 2026-08-28

- added production-to-preview regression comparisons with protected preview
  headers that are never persisted in outputs;
- grouped findings by inferred page templates and added interactive template
  analytics to the local HTML report;
- added local SnapshotV2 history, trend reports, and comparisons between saved
  runs;
- exposed `groupIssuesByTemplate()` and `buildHistorySeries()` through the core
  workspace API.

## 0.6.0 — 2026-08-16

- added reusable two-phase `planScan()` and `scan()` workflows without
  repeating robots or sitemap requests;
- made breadth-first crawl scheduling deterministic across concurrency levels;
- moved config, snapshot, report, and durable NDJSON checkpoint files behind
  the `@seo-crawl-audit/core/node` subpath;
- narrowed the core root to a stable typed application API and immutable rule
  metadata;
- split current and regression evaluators while preserving rule IDs and issue
  fingerprints;
- made partial diffs coverage-aware through `DiffResult.complete`;
- made cancellation return valid partial snapshots, flush checkpoints, and use
  CLI exit code `130` after SIGINT or SIGTERM;
- split the CLI into typed parser, UI, and command handlers that use only public
  core APIs;
- isolated a testable GitHub Action runner and kept the Action repository-only;
- enabled strict TypeScript, ESLint boundaries, coverage thresholds, clean
  package smoke tests, and a nine-combination platform compatibility matrix;
- kept SnapshotV2, config precedence, CLI flags, normal exit codes, HTML/JSON
  contracts, and all existing local SEO checks compatible.

## 0.5.0 — 2026-08-16

- migrated the engine and CLI to TypeScript npm workspaces;
- added the stable core API, SnapshotV2, v1 migration, config schema, and
  deterministic configuration hashes;
- added a bounded worker pool, per-origin pacing, retry/backoff, `Retry-After`,
  redirect tracking, cancellation, size limits, and injectable runtime adapters;
- replaced sitemap regular expressions with validated XML parsing and gzip
  support;
- expanded the registry to more than 40 explicit audit and regression rules;
- added stable fingerprints, owners, remediation, suppressions, severity
  overrides, budgets, and issue lifecycle;
- rebuilt HTML reports with lifecycle tabs, filters, CSV export, print layout,
  local branding, partial state, and improved empty states;
- added a self-contained GitHub Action with JSON/HTML outputs, annotations, job
  summary, and configurable failure threshold;
- added local fixtures for retries, redirects, gzip, cancellation, migration,
  resume, rules, HTML safety, Action execution, and a 10k-page memory smoke test;
- expanded CI to Node.js 20, 22, and 24 on Linux, macOS, and Windows.

## 0.1.2

- added request pacing, checkpoint resume, partial reports, automatic sitemap
  discovery, interactive page limits, and the GitHub Pages report example.
