# Core public API

`@seo-crawl-audit/core` is the typed, local engine shared by the CLI and
GitHub Action. The root export is intentionally small and stable. Node.js file
adapters live in the separate `@seo-crawl-audit/core/node` subpath.

The scoped package is currently private to this npm workspace and is not
available as a standalone npm install. This guide documents the repository API
used by the CLI and Action and provides a compatibility boundary for future
embedding. Install `seo-crawl-audit` when using the supported CLI distribution.

```ts
import {
  audit,
  diff,
  getRuleDefinitions,
  migrateSnapshot,
  planScan,
  renderReport,
  scan,
} from "@seo-crawl-audit/core";
```

Raw fetchers, parsers, crawler helpers, and filesystem functions are not root
exports. Node.js 20.19 or newer is required.

## `planScan(config, options?)`

Planning normalizes configuration and the start URL, reads `robots.txt`, finds
and parses the sitemap or sitemap index, and returns a versioned `ScanPlan`.
It does not request HTML pages.

```ts
const controller = new AbortController();
const plan = await planScan(
  { url: "https://example.com/", sitemap: "auto", maxPages: 100 },
  {
    signal: controller.signal,
    fetch: globalThis.fetch,
    onEvent(event) {
      if (event.type === "sitemap") {
        console.log(event.candidateCount);
      }
    },
  },
);
```

`candidateCount` is `null` when no sitemap exists. In that case `scan()` uses
breadth-first same-origin link discovery.

## `scan(configOrPlan, options?)`

Passing config is the convenient one-phase form; `scan()` calls `planScan()`
internally. Passing a prepared plan avoids repeating robots and sitemap
requests, which is useful when a UI needs to show a page-limit choice first.

```ts
import { createFileCheckpointStore } from "@seo-crawl-audit/core/node";

const result = await scan(plan, {
  limit: 100,
  signal: controller.signal,
  fetch: globalThis.fetch,
  checkpointStore: createFileCheckpointStore(".seo-audit.checkpoint.ndjson"),
  onEvent(event) {
    if (event.type === "progress") {
      console.log(`${event.completed}/${event.total}`);
    }
  },
});
```

Supported runtime injection points are `fetch`, `AbortSignal`, logger,
`onEvent`, and a typed checkpoint store. The engine is silent unless a logger
or event handler is provided.

The event union includes `plan-start`, `robots`, `sitemap`, `scan-start`,
`resume`, `page`, `retry`, `checkpoint`, `progress`, `complete`, and
`cancelled`. Event and storage callback failures reject the operation. Normal
page/network failures become `PageSnapshot.error` evidence.

Cancellation is a successful partial outcome, not invalid data. The returned
snapshot has `partial: true`, its completed pages remain usable, the checkpoint
is flushed and retained, and a `cancelled` event reports the actual page count.

## `audit(snapshot, ruleSet?)`

Returns current issues after applying enabled rules, severity overrides, and
unexpired suppressions. `getRuleDefinitions()` returns immutable metadata for
the built-in registry. Custom evaluators are not accepted.

## `diff(previous, current, ruleSet?)`

Returns `newIssues`, `ongoingIssues`, `resolvedIssues`, `unchangedIssues`,
`issues`, `budgetExceeded`, and `complete`.

If the current snapshot is partial or truncated, `complete` is `false`.
Regressions on pages that were actually checked are still returned, but
unchecked pages are not marked missing or resolved and site-wide absence/count
regressions are deferred.

## `renderReport(data, options?)`

Purely returns a self-contained HTML string. It does not import `fs` or write a
file. The report supports lifecycle tabs, filters, CSV export, print layout,
local branding, HTML-safe embedded JSON, an explicit incomplete-comparison
state, and an in-browser `English / Українська` selector. The selected language
applies to the complete interface, issue text, remediation, and CSV without
changing issue fingerprints or snapshot data. Reports also include
dependency-free interactive statistics for severity, frequent rules, owners,
regression lifecycle, and inferred page templates. Chart controls are
keyboard-accessible and reuse the same filters as the issue table.

`ReportData.pages` remains compatible with `{ url: string }[]`. Pass the
optional `pageDetails: PageSnapshot[]` to enable the detailed local Page
Explorer. The renderer embeds a compact projection rather than the full
snapshot, and reports with URL-only page data remain supported.

## `groupIssuesByTemplate(issues)`

Returns deterministic presentation groups for repeated route shapes. Numeric
IDs, UUIDs, dates, hashes, and varying sibling slugs are replaced with readable
placeholders. The function is pure and does not modify issue fingerprints or
snapshot data.

## `buildHistorySeries(snapshots)`

Builds a chronological trend model from local SnapshotV2 objects. Points
include severity totals, affected/page/sitemap counts, crawl depth, and
new/resolved issue counts. The function is deterministic and performs no file
or network I/O.

## `migrateSnapshot(input)`

Validates and normalizes SnapshotV2 and upgrades baseline schema v1. SnapshotV2
JSON remains stable across the 0.6 architecture release.

## Node.js adapters

```ts
import {
  createFileCheckpointStore,
  findConfigFile,
  loadConfig,
  readHistorySnapshots,
  readSnapshot,
  writeHistorySnapshot,
  writeReport,
  writeSnapshot,
} from "@seo-crawl-audit/core/node";
```

Snapshot and report writes use an atomic temporary-file rename. The NDJSON
checkpoint adapter serializes concurrent appends, reads compatible v1 headers,
deduplicates normalized URLs, ignores only an unfinished final record, and
rejects earlier corruption.

History adapters store complete SnapshotV2 files in a caller-selected local
directory and return their paths with parsed snapshots. A missing directory is
an empty history; malformed snapshot files remain explicit errors.

Successful pages are reused. Transient failures and HTTP 5xx pages are fetched
again on resume. Identity excludes page limit, concurrency, delay, rules, and
branding, so a step scan can continue from 100 to 200 to 300 pages without
discarding compatible results.

## Config schema

The package exposes `@seo-crawl-audit/core/config.schema.json` as well as
`validateConfig()` and `resolveConfig()`. Resolution order is CLI values,
config file, saved baseline, then safe defaults.

## Targeted retry (0.18.0)

`selectRetryUrls(snapshots, { statuses?, networkErrors? })` selects observed failures without network access. `planRetry(snapshots, { statuses?, networkErrors?, config?, fetch?, signal? })` refreshes robots only for a nonempty selection and returns a bounded retry plan for `scan`. `retryOutcome(pages)` counts recovered, still-failing and blocked pages. The resulting snapshot carries `retry` provenance and remains a subset (`truncated: true`), even when every selected page completes. See [retry semantics](retry.md).

## `scanGeo(urls, options?)` and `inspectGeoHtml(url, html, status?, headers?)`

Opt-in GEO observations are separate from the standard SEO issue lifecycle.
`scanGeo` accepts 1–100 explicit same-origin HTTP(S) URLs and optional `fetch`,
`signal`, `timeout`, `delay`, and `checkAiFiles` settings. It respects robots.txt,
uses ordinary scanner requests and refuses cross-origin redirects. It returns a
`GeoReport` with per-page checks and optional AI guidance file observations.
`inspectGeoHtml` is the offline equivalent for one HTML response (lower-case
header names). `GEO_BOTS` lists the six declared robots agents checked.
See [GEO checks](geo.md) for statuses and interpretation limits. Neither API
proves real-bot access, Google indexing, schema.org compliance or AI visibility.
