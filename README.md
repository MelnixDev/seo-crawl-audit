<p align="center"><img src="docs/brand/logo-512.png" width="144" height="144" alt="SEO Crawl Audit crab logo"></p>

# SEO Crawl Audit

[![Latest release](https://img.shields.io/github/v/release/MelnixDev/seo-crawl-audit)](https://github.com/MelnixDev/seo-crawl-audit/releases/latest)

**Find technical SEO issues. Keep the evidence. Catch regressions.**

**Free for personal and commercial use.** Run audits and generate reports
without a subscription or credit card. Open source under the
[MIT license](LICENSE).

A local-first crawler with HTML reports, versioned JSON
snapshots and ten MCP tools for Codex, Claude Code and Claude Desktop. Plan a
bounded crawl, inspect concrete URL findings and compare runs after a deployment.
No SEO service account or SEO API key is required. Scans default to 100 pages
and respect robots.txt.

[Product website](https://melnixdev.github.io/seo-crawl-audit/) ·
[See a failing SEO check](https://melnixdev.github.io/seo-crawl-audit/#regression-demo) ·
[Choose your installation](docs/native-plugins.md) ·
[CLI quick start](#requirements-and-installation)

The screenshots show the actual 0.26.1 interface with controlled local fixtures or deterministic demonstration data. They contain no personal workspace paths or customer audits; the regression example is synthetic.

## Verify expected HTML titles

Use a JSON manifest to check an exact list of URLs and their expected titles:

```json
{
  "siteUrl": "https://example.com",
  "pages": [
    { "url": "/guides/getting-started", "expectedTitle": "Getting started | Example Site" }
  ]
}
```

```sh
seo-audit verify-titles title-manifest.json --json
```

The command starts from the URLs in the manifest and does not discover sitemap or linked pages.
It preserves query strings and trailing slashes, respects robots by default, and reports
mismatches and unverified URLs separately. Blank titles count as mismatches. Redirects, blocked
pages and HTTP failures count as unverified, so an incomplete check fails. Use `--all` for
a manifest with more than 5,000 URLs. Build expected titles from an independent content inventory or
publishing specification. MCP clients can run the same check with
`seo_audit_verify_titles` and save a JSON report in the workspace.

## Choose your client

| Client | Package and workspace |
| --- | --- |
| **Codex** | ZIP plugin and local marketplace. Configure one explicit, non-overlapping audit workspace before importing. Calls must name that workspace. [Setup](docs/native-plugins.md#codex-desktop-configure-then-install) |
| **Claude Code** | Same ZIP, loaded from outside the audited project. Uses Claude Code’s project directory. [Setup](docs/native-plugins.md#claude-code) |
| **Claude Desktop** | MCPB extension with a required existing-directory picker. [Setup](docs/native-plugins.md#claude-desktop-chat) |

Recheck only failed URLs from saved snapshots, without crawling the rest of the site:

```sh
npx seo-crawl-audit retry baseline.json --status 503 --all --output retry.json
```

Omit `--status` to select previous HTTP 400–599 and network failures. The default budget remains 100; `--all` explicitly selects the entire failure set. Output is a separate, subset-labelled snapshot/report, and source snapshots are preserved. [Retry guide](https://github.com/MelnixDev/seo-crawl-audit/blob/main/docs/retry.md).

Current npm release: **0.26.1**. In Issues, select Duplicate title, Duplicate description or Duplicate content to compare matching URLs in expandable groups. See the
[release notes](docs/releases/0.26.1.md) for coverage and result details.
No public directory listing or client endorsement is implied. The CLI remains
available through npm; its [quick start](#requirements-and-installation) is below.

The crawler sends HTTP requests to your chosen site and keeps artifacts in your
configured workspace. Your AI client receives tool results under its own data
policies. A crawl measures observed pages; it does not establish Google indexing,
rankings, traffic or complete site coverage.

### A reproducible reference report

![SEO Crawl Audit reference report rendered from deterministic four-page example data](docs/site/media/native-report-pages.png)

This report was rendered by the 0.26.1 engine from deterministic reference data:
four example pages and eight synthetic historical runs. It is not a live audit
of quotes.toscrape.com or an installed AI-client interface. [Watch the report walkthrough](docs/site/media/native-workflow.mp4).

## Report preview

The Pages view includes observed inlinks, their source pages, broken and
redirecting targets, depth filters, and inferred URL templates.
[Read the site architecture guide](docs/site-architecture.md).

The report is a self-contained HTML file: open it locally, share it as an
artifact, or publish the same file on GitHub Pages. Charts and filters work
without a server.

### Local web UI

![SEO Crawl Audit local scan interface](docs/images/report-local-ui.png)

Run `seo-audit serve` to start scans from a loopback-only browser interface,
follow progress, and open the generated local report. Choose Quick (100),
Standard (1,000), Full sitemap, or a Custom page limit. Full sitemap first shows
the discovered URL count and requires explicit confirmation above 5,000 URLs.

### Overview and priorities

![SEO Crawl Audit summary cards and priority checks](docs/images/report-overview.png)

The overview keeps scan coverage, issue counts, and locally stored trends in
one place. The example screenshot uses synthetic history, not live crawl data.

The local UI also has a **History / Історія** section. Select two saved
same-site runs to compare observed findings without recrawling. The comparison
runs in a background worker and saves a separate HTML report, Markdown summary,
and grouped CSV. Partial coverage and findings that cannot be verified are
labelled instead of being counted as repairs. See the
[local comparison guide](docs/local-comparisons.md).

The same local History panel also draws issue trends from saved runs (20 by
default, or 50/100 on request). Dashed segments flag incomplete coverage or a
changed evaluation policy; lower counts alone do not prove SEO improvement.
See [local trends](docs/local-trends.md) for coverage and automation semantics.

### Site metrics

![SEO Crawl Audit site metrics and crawl coverage](docs/images/report-metrics.png)

Site metrics separate measured crawl data from external provider values, with
the source and connection state shown for every indicator.

### Page Explorer

![SEO Crawl Audit Page Explorer with filters and per-page issue counts](docs/images/report-pages.png)

Browse checked URLs, filter by HTTP status or indexability, and open a page for
its crawl details and current issues. The table does not claim that a page is
indexed by a search engine.

### Interactive issue analytics

![SEO Crawl Audit interactive issue statistics](docs/images/report-analytics.png)

Select chart rows to combine severity, check, owner or lifecycle, and page
template filters. **Share** shows each count as a percentage of all issues.
Remove a filter with × or use **View issues** to inspect matching URLs.

Icons are embedded in the HTML. Tab and page transitions follow your device’s
reduced motion preference.

**What to fix first** opens a check across all pages. Choose **Restore previous
filters** to return to your selection. For duplicate checks, switch between
**Table** and **Groups** to compare URLs.

### Filtered issue table

![SEO Crawl Audit issue table with evidence and remediation](docs/images/report-issues.png)

Chart selections and report filters narrow the table to the findings that need
attention, with evidence and remediation kept alongside each issue.

### Compare duplicate titles

![One shared title expanded to show three URLs with indexing allowed](docs/images/report-duplicates.png)

In **Issues**, select **Duplicate title** and expand a group to see every matching URL.
Choose **Indexing allowed** to focus on pages without an observed indexing block.
Exclude paths before exporting CSV to keep the same scope in the spreadsheet.

## Highlights

- automatic `robots.txt`, sitemap, sitemap-index, and gzip sitemap support;
- bounded concurrency with a per-origin request delay;
- retries for timeouts, `429`, and temporary `5xx`, including `Retry-After`;
- redirect-chain and redirect-loop detection;
- 40+ explicit audit and regression rules with stable fingerprints;
- SnapshotV2 with automatic baseline v1 migration;
- `new`, `ongoing`, `resolved`, and `unchanged` issue lifecycle;
- resumable scans and a useful report even after interruption;
- local SnapshotV2 history with issue, page-count, sitemap, and crawl-depth
  trends—without a hosted account;
- English/Ukrainian report localization, filters, CSV export, print layout,
  and local report branding;
- interactive issue statistics for severity, frequent checks, ownership, and
  regression lifecycle, with chart-to-table filtering;
- a dedicated Site Metrics view with crawl-derived measurements, a clearly
  labelled Google `site:` estimate, and optional public RDAP domain data;
- a loopback-only browser interface for starting and stopping local scans;
- safe environment-based authentication for private `doctor`, `scan`,
  `check`, Action, and production-versus-preview workflows;
- configuration, suppressions with expiry, severity overrides, and budgets;
- a self-contained GitHub Action that runs inside the GitHub runner;
- a local STDIO MCP server and project skills for Codex, Claude Code, and
  OpenCode;
- typed engine API with injectable `fetch`, checkpoints, events, logger, and
  `AbortSignal`.

The project intentionally does not calculate an opaque overall SEO score.
Every finding names the affected URL, rule, risk, evidence, owner, and suggested
remediation.

## Requirements and installation

Node.js 20.19 or newer is required.

Try the demo before scanning your own site:

```bash
npx seo-crawl-audit demo
```

The demo compares a fictional production site with a preview that adds
`noindex` to its pricing page, then checks the repaired preview. It saves two
self-contained HTML reports. Use `--no-open` in scripts or CI.

Run without installing:

```bash
npx seo-crawl-audit https://example.com/
```

Or install the CLI globally:

```bash
npm install --global seo-crawl-audit
seo-audit --version
```

For repository development:

```bash
git clone https://github.com/MelnixDev/seo-crawl-audit.git
cd seo-crawl-audit
npm install
npm run build
npm link --workspace seo-crawl-audit
```

## Initialize a project

Create a safe configuration in an existing project:

```bash
npx seo-crawl-audit init https://example.com/
```

The interactive setup can also create a manual, scheduled, or pull-request
GitHub Actions workflow. For a site whose content is published outside pull
requests, generate the scheduled workflow:

```bash
npx seo-crawl-audit init https://example.com/ \
  --workflow scheduled \
  --yes
```

Existing config and workflow files are never replaced without an explicit
confirmation or `--force`. The generated `.gitignore` recommendations exclude
runtime checkpoints, local history, and reports, but intentionally keep the
optional `.seo-audit.json` regression baseline available for version control.

[Read the complete initialization guide](docs/initialization.md).

Verify the project setup without starting a full crawl:

```bash
seo-audit doctor
seo-audit doctor --offline
```

[Read the project diagnostics guide](docs/doctor.md).

Start the local browser interface:

```bash
seo-audit serve
seo-audit serve https://example.com/
seo-audit serve --port 4180
seo-audit serve --no-open
```

Pass a URL to prefill the scan target and avoid accidentally reusing a value
restored by the browser. The command opens the interface in the default browser. Use `--no-open` in CI,
remote shells, or when you prefer to open the printed URL manually. It binds
only to `127.0.0.1`, runs the same core crawler, and keeps snapshots,
checkpoints, and reports in the current directory. Best-effort Google `site:`
and public RDAP data are updated through a separate Site Metrics action after a
scan, without crawling the pages again; every estimate is labelled and kept
separate from authoritative Search Console data.
[Read the Site Metrics guide](docs/site-metrics.md).
[Read the large-scan and resume guide](docs/large-scans.md).

Agents can use the local STDIO MCP server and a portable project skill:

```bash
npx seo-crawl-audit agent-init --platform all
```

This prepares project-scoped integrations for Codex, Claude Code, and OpenCode
without replacing existing configuration files. [Read the agent integration
guide](docs/agent-integration.md).

Protected preview or staging site credentials can be supplied through a named
JSON environment variable. [Read the authenticated scans guide](docs/authenticated-scans.md).

## Five-minute example

[Quotes to Scrape](https://quotes.toscrape.com/) is a public educational site
made for crawler practice. It is unrelated to this project and keeps the
example small.

```bash
seo-audit scan https://quotes.toscrape.com/ \
  --no-sitemap \
  --pages 10 \
  --output quotes-baseline.json \
  --report quotes-report.html
```

Run a comparison later:

```bash
seo-audit check https://quotes.toscrape.com/ \
  --baseline quotes-baseline.json \
  --pages 10 \
  --report quotes-changes.html
```

For a JavaScript-rendered site, install the optional adapter and Chromium:

```bash
npm install --save-dev playwright
npx playwright install chromium
seo-audit scan https://example.com/ --render playwright
```

HTTP remains the default and does not execute page JavaScript. Playwright runs
page JavaScript with service workers disabled. It blocks requests and WebSockets
to known analytics destinations and common self-hosted tracker endpoints.
Dedicated analytics hosts are also blocked at Chromium name resolution. Inline
analytics embedded in site code, custom proxies, and redirects to tracking paths
on shared hosts can still run when browser rendering is enabled.

## Commands

### `seo-audit init [url]`

Creates `seo-audit.config.json`, adds safe local artifact recommendations to
`.gitignore`, and can create an optional GitHub Actions workflow.

```bash
seo-audit init https://example.com/
seo-audit init https://example.com/ --workflow manual --yes
seo-audit init https://example.com/ --workflow scheduled --yes
seo-audit init https://example.com/ --workflow pull-request --yes
```

Workflow modes are `none`, `manual`, `scheduled`, and `pull-request`.

### `seo-audit agent-init`

Installs a portable project skill and project-scoped MCP configuration for
Codex, Claude Code, OpenCode, or all three. Existing files are preserved unless
`--force` is explicitly supplied.

```bash
seo-audit agent-init --platform all
seo-audit agent-init --platform codex --directory ./my-project
```

### `seo-audit mcp`

Starts the local STDIO MCP server used by compatible coding agents. It normally
runs through generated agent configuration rather than as an interactive shell
command.

```bash
seo-audit mcp
```

### `seo-audit doctor [url]`

Checks the local Node.js runtime, configuration, output access, start page,
robots.txt, and sitemap without crawling linked HTML pages. Node.js is required
only on the machine running the CLI; the audited site can use any server stack.

```bash
seo-audit doctor
seo-audit doctor https://example.com/
seo-audit doctor --offline --json
```

### `seo-audit <url>`

Shortcut for `seo-audit scan <url>`.

```bash
seo-audit https://example.com/
```

### `seo-audit scan <url>`

Crawls a site, audits its current state, saves SnapshotV2, and optionally writes
an HTML report.

```bash
seo-audit scan https://example.com/
seo-audit scan https://example.com/ --pages 250
seo-audit scan https://example.com/ --all
```

For a protected site, keep headers outside command history and project files:

```bash
export SEO_AUDIT_SITE_HEADERS='{"Authorization":"Bearer …"}'
seo-audit scan https://preview.example.com/ \
  --headers-env SEO_AUDIT_SITE_HEADERS
```

When a sitemap is found in an interactive terminal, the menu offers the first
100 pages, every sitemap URL, groups of 100 with confirmation, or a custom
number. `--pages` and `--all` skip the menu. If no sitemap is found, press Enter
to continue through same-origin internal links, or enter the full sitemap URL.
With `--json`, progress is written to stderr so stdout remains valid JSON for
scripts and CI. The CLI shows the planning phase, robots/sitemap status, crawl
phase, retries, and a live page progress bar while it runs.

### `seo-audit check [url]`

Crawls again and compares the result with a saved baseline.

```bash
seo-audit check
seo-audit check https://preview.example.com/
seo-audit check --baseline production-seo.json --strict
```

Without `url`, the saved site URL is used. A different origin supports
production-to-preview comparison while keeping paths comparable. New
error-level findings return exit code `1`; `--strict` also blocks on warnings.
If `scan` receives SIGINT or SIGTERM, it flushes completed pages, writes the
partial snapshot/report, keeps the checkpoint, and exits with code `130`.

### `seo-audit compare`

Scans production, requests the same paths from a preview deployment, and
reports only SEO regressions introduced by the preview:

```bash
seo-audit compare \
  --production https://example.com/ \
  --preview https://preview-123.example.dev/ \
  --pages 100 \
  --report preview-seo-report.html
```

For a protected deployment, put request headers in an environment variable as
a JSON object and pass only its name on the command line:

```bash
export SEO_AUDIT_PREVIEW_HEADERS='{"Authorization":"Bearer …"}'
seo-audit compare \
  --production https://example.com/ \
  --preview https://preview-123.example.dev/ \
  --preview-headers-env SEO_AUDIT_PREVIEW_HEADERS
```

Header values are used only by the injected request adapter. They are never
written to snapshots, reports, checkpoints, or JSON output. Errors block the
release with exit code `1`; `--strict` also blocks on warnings.

### `seo-audit report [baseline]`

Regenerates HTML from a saved snapshot without network requests.

```bash
seo-audit report
seo-audit report quotes-baseline.json --report quotes-report.html
```

### `seo-audit history [url]`

Lists locally saved runs and creates an HTML report with issue trends:

```bash
seo-audit history https://example.com/
seo-audit history --history-dir ./audit-history --report history.html
seo-audit history https://example.com/ --json --trend-limit 50
```

Compare any two saved runs without crawling:

```bash
seo-audit history \
  --from .seo-audit/history/older.snapshot.json \
  --to .seo-audit/history/newer.snapshot.json \
  --report selected-runs.html
```

## Options

```text
--baseline <file>       Baseline input for check (default: .seo-audit.json)
--config <file>         Config file (default: seo-audit.config.json)
--output <file>         Snapshot output for scan (default: .seo-audit.json)
--report <file>         HTML report output (default: seo-audit-report.html)
--no-report             Disable automatic HTML report generation
--no-cache              Disable checkpoint caching and resume
--pages <number>        Scan an exact number of pages
--all                   Scan every URL found in the sitemap
--max-pages <number>    Deprecated alias for --pages
--concurrency <number>  Concurrent requests (default: 5)
--delay <ms>            Delay between starts per origin (default: 100)
--timeout <ms>          Per-request timeout (default: 10000)
--sitemap <url>         Use a specific sitemap or sitemap index
--no-sitemap            Skip sitemap discovery and crawl internal links
--include-query         Treat query-string URLs as separate pages
--trailing-slash <mode> Preserve URL paths (default: preserve), or opt into strip
--ignore-robots         Ignore robots.txt disallow rules
--strict                Fail check on warnings as well as errors
--headers-env <name>    Read target headers from a JSON environment variable
--production <url>      Production URL for compare
--preview <url>         Preview deployment URL for compare
--production-headers-env <name>
                        Read production headers from a JSON environment variable
--preview-headers-env <name>
                        Read preview headers from a JSON environment variable
--history-dir <path>    Local snapshot history directory
--trend-limit <n>       Trend range: 20 (default), 50, or 100 saved runs
--no-history            Do not save this scan to local history
--from <snapshot>       Older snapshot for an explicit history comparison
--to <snapshot>         Newer snapshot for an explicit history comparison
--directory <path>      Project directory for init
--workflow <mode>       Init workflow: none, manual, scheduled, or pull-request
--yes                   Accept safe init defaults without prompting
--force                 Allow init to replace existing generated files
--offline               Skip doctor network checks
--platform <name>       Agent integration: codex, claude, opencode, or all
--json                  Print machine-readable output
--help                  Show help
--version               Show the installed version
```

## Configuration

The repository includes [`seo-audit.config.json`](seo-audit.config.json) and a
[JSON Schema](packages/core/config.schema.json). CLI flags take precedence over
the config file, which takes precedence over the saved baseline, followed by
safe defaults.

```json
{
  "$schema": "./packages/core/config.schema.json",
  "url": "https://example.com/",
  "sitemap": "auto",
  "maxPages": 100,
  "concurrency": 5,
  "delay": 100,
  "timeout": 10000,
  "respectRobots": true,
  "includeQuery": false,
  "trailingSlash": "preserve",
  "enabledRules": null,
  "severityOverrides": {
    "low-word-count": "info"
  },
  "suppressions": [
    {
      "rule": "missing-description",
      "urlPattern": "/legal/**",
      "reason": "Description intentionally omitted",
      "expiresAt": "2027-01-01"
    }
  ],
  "regressionBudgets": {
    "error": 0,
    "warning": 3
  },
  "report": {
    "agencyName": "Example Agency",
    "logo": "https://example.com/logo.png",
    "primaryColor": "#3157d5"
  }
}
```

Expired suppressions stop matching automatically, so the issue appears again.
`urlPattern` accepts `*` within one path segment and `**` across segments.

## What is checked

The rule registry covers access and HTTP failures, meta and header `noindex`,
robots blocking, canonical validity and targets, redirects, sitemap consistency,
titles, descriptions, headings, internal links, orphan pages, hreflang,
structured data syntax, language declarations, exact duplicate content, social
metadata, image alt attributes, and low word count.

Regression-only checks cover newly introduced indexing blocks, status changes,
metadata removal or edits, redirect changes, robots changes, and sharp sitemap
URL loss.

[Read the rule-by-rule documentation](docs/rules.md) ·
[Українська версія довідника правил](docs/rules.uk.md).

## Snapshots, lifecycle, and checkpoints

SnapshotV2 records schema, engine and rule-set versions, generated time, config
hash, robots and sitemap state, normalized page data, link-graph summary, and
crawl statistics. Baseline schema v1 is upgraded automatically when read.

Issues use a stable 24-character fingerprint. A comparison separates:

- `newIssues` — absent from the previous snapshot;
- `ongoingIssues` — same issue identity with changed evidence;
- `resolvedIssues` — present before but absent now;
- `unchangedIssues` — same identity and evidence.

`DiffResult.complete` is `false` for partial or truncated comparisons. Findings
on checked pages are still reported, while unchecked pages are not falsely
classified as missing or resolved.

During `scan`, completed normalized page results are appended to
`.seo-audit.checkpoint.ndjson`. Full HTML is not cached. Running the same
compatible command resumes without requesting saved pages again. The checkpoint
is removed after completion and retained after interruption. Successful pages
are reused; transient failures and HTTP 5xx results are refreshed. Only an
unfinished final NDJSON record is recoverable—earlier corruption is reported.
For large runs, the NDJSON journal stays on disk until the final snapshot and
report are written successfully. Checkpoint inspection is streamed instead of
loading the entire journal as text. The supported local UI and MCP ceiling is
50,000 pages; use a responsible delay and scan only sites you may crawl.

Every completed scan and check also saves a full SnapshotV2 beside the selected
baseline under `.seo-audit/history/`. Use `--history-dir` to move it or
`--no-history` for an ephemeral run. History is read directly from disk; no URL,
snapshot, or metric is uploaded. The HTML trend view shows errors, warnings,
informational findings, new/resolved issues, page count, sitemap count, and
maximum crawl depth.

## HTML and CSV report

The portable HTML file contains no external script, font, or tracking request.
It includes:

- an `English / Українська` language selector that translates the complete
  interface, rule names, findings, remediation, lifecycle labels, and CSV;
- dependency-free interactive charts for severity, most frequent checks,
  inferred page templates, and owner or regression-lifecycle distribution;
  selecting a chart item filters
  the issue table and selecting it again clears that filter;
- summary cards and partial-scan state;
- current and lifecycle tabs;
- severity, rule, inferred template, owner, and URL/text filters;
- a Pages / Сторінки explorer with status, observed indexability, metadata,
  depth, transfer size, links, page-level issue counts, and on-demand details;
- page search, status/indexability/issue filters, deterministic sorting,
  pagination, and filtered page CSV export;
- evidence, before/after values, remediation, and fingerprint;
- engine and rule-set versions;
- client-side CSV export;
- print-friendly PDF layout;
- optional local agency name, logo, and primary color;
- clear clean-report and no-filter-match states.

Reports render only the current paginated issue rows, debounce text search, and
build CSV only when requested. Reports above 25,000 issues show a performance
notice while remaining self-contained.

Page Explorer uses only the current snapshot and makes no network requests.
Its indexability labels describe crawler-observed restrictions; they do not
claim that a search engine has indexed a URL. Reports made from legacy minimal
page data keep working and show unavailable details as `—`.

Template grouping turns repeated findings such as `/products/red-shoe` and
`/products/blue-shirt` into `/products/:slug`. Numeric IDs, UUIDs, dates, and
hashes have stable placeholders. Grouping changes only presentation: rule IDs,
evidence, snapshots, and issue fingerprints remain unchanged.

Writes are atomic. Interactive scans refresh a partial report while results are
being checkpointed, so interruption does not discard already completed work.

## GitHub Action

The Action crawls entirely inside the GitHub runner. It produces exit status,
JSON summary, HTML report, job summary, and annotations for error-level
regressions.

```yaml
name: SEO regression check
on: [pull_request]

jobs:
  seo:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: MelnixDev/seo-crawl-audit@v0.26.1
        id: seo
        with:
          url: https://preview.example.com/
          baseline: .seo-audit.json
          config: seo-audit.config.json
          fail-on: error
          report: seo-audit-report.html
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: seo-crawl-audit-report
          path: |
            ${{ steps.seo.outputs.report }}
            ${{ steps.seo.outputs.summary }}
```

[Read all Action inputs, outputs, and generated workflow modes](docs/github-action.md).

## Core API and repository structure

The npm workspace separates reusable concerns:

```text
packages/core    @seo-crawl-audit/core — scan, audit, diff, snapshots, reports
packages/cli     seo-crawl-audit       — terminal UX and npm executable
packages/action  @seo-crawl-audit/action — GitHub runner entry point
packages/mcp     @seo-crawl-audit/mcp  — private STDIO adapter bundled into CLI
```

`@seo-crawl-audit/core` is currently an internal workspace package and is not
published separately on npm. Install `seo-crawl-audit` for the supported,
self-contained CLI. The imports below document the repository API used by the
CLI, Action, and MCP adapter and are intended for contributors working in this
workspace.

```ts
import { audit, planScan, scan } from "@seo-crawl-audit/core";
import { createFileCheckpointStore } from "@seo-crawl-audit/core/node";

const plan = await planScan({ url: "https://example.com/", maxPages: 100 });
const result = await scan(plan, {
  signal: controller.signal,
  checkpointStore: createFileCheckpointStore(".seo-audit.checkpoint.ndjson"),
  onEvent(event) {
    if (event.type === "progress") console.log(event.completed, event.total);
  },
});

const issues = audit(result.snapshot);
```

[Read the typed public API guide](docs/public-api.md) and the
[architecture notes](docs/architecture.md).

## Responsible crawling and safe defaults

- delay: `100 ms` between request starts per origin;
- concurrency: `5`;
- timeout: `10 s`;
- `robots.txt` respected;
- same-origin page discovery;
- query strings excluded;
- HTML limited to `5 MiB` and robots to `512 KiB`;
- retries are bounded and use exponential backoff with jitter;
- `Retry-After` is honored up to 30 seconds;
- redirects are limited to 10.

Use a longer delay for a small site or a server you do not control:

```bash
seo-audit https://example.com/ --delay 500
```

Use `--delay 0` only for local or explicitly controlled fixtures.

## Current scope

- fast HTTP crawling by default, with separate opt-in Playwright rendering;
- same-origin crawl discovery;
- sitemap and internal-link seeding;
- non-HTML responses are recorded but not parsed for page metadata;
- HTTP authentication headers are supported; interactive login flows and browser session authentication are not supported;
- results are normalized and ordered for reproducible output.

## Development

```bash
npm run build
npm test
npm run check
```

CI covers Node.js 20, 22, and 24. Tests use local HTTP fixtures for robots,
sitemaps, gzip, retries, redirects, cancellation, checkpoint resume, migration,
rules, lifecycle, HTML escaping, npm packaging, and the GitHub Action.

Maintainers publish the CLI through token-free
[npm trusted publishing](docs/publishing.md).

## License

MIT

### Pagination and duplicate titles (0.16.0)

Exact duplicate titles across successful indexable/self-canonical pages are critical errors. Query-pagination duplicates receive a dedicated `pagination-title-duplicate` finding; `near-duplicate-title` is a bounded review warning. These findings identify risks, not confirmed causes of Google exclusion. Use `seo-audit scan https://example.com/collection --no-sitemap --include-query --max-pages 100` and inspect checked URLs to include pagination absent from sitemaps.

### Trailing-slash URL policy

Paths are preserved by default: `/section` and `/section/` are distinct resources. Use `--trailing-slash strip` or `"trailingSlash": "strip"` only for legacy traversal compatibility; the option is also available on MCP scan/planning inputs and through the Action configuration file. Final URLs, canonical targets and hreflang are observed metadata and retain their actual paths and queries even in strip mode.

Older snapshots without URL policy metadata are read as legacy strip observations, without guessing the original paths. New observation checkpoints do not reuse old normalized page records. Comparisons across URL/observation policy changes are incomplete and do not claim resolutions or missing pages caused solely by changed URL keys; capture a fresh baseline under the intended policy. See [issue #32](https://github.com/MelnixDev/seo-crawl-audit/issues/32).

### Non-interactive page budgets

Non-TTY and `--json` scans honor the resolved `maxPages` from configuration (or saved configuration where applicable); without a supplied limit the safe default is 100. Explicit `--pages N`/`--max-pages N` or intentional `--all` override that budget. An interactive menu selection is also an explicit user choice. Limits are capped by the discovered candidate count when a sitemap is available.

### GEO technical checks

Use the opt-in `seo_audit_geo` MCP tool for explicit same-origin URLs. It checks declared bot policies, challenge markers, snippet restrictions, semantic content and attribution, structured-data syntax/shapes, and optional AI guidance files. Missing `llms.txt` is advisory, never a requirement. See [GEO checks and limitations](docs/geo.md).

### Narrow an Issues export

Choose **Indexing allowed** to keep HTML pages with no observed indexing block. This does not confirm search engine inclusion. Enter comma-separated paths or absolute URLs such as /prices-drop, /best-sales, /new-products. Exact paths include every query variant. Absolute URLs also match the origin. These filters affect issue CSV and duplicate peers, leaving the snapshot and Pages export intact. Non-TTY scans send progress to stderr every ten seconds.

### Optional JSON-LD policy

Add this section to seo-audit.config.json to check inline FAQPage → mainEntity → Question (name, acceptedAnswer) → Answer (text) and require nonempty fields on matching nodes.

    {"structuredData":{"faq":true,"required":{"BlogPosting":["headline","author"],"Product":["name"],"Offer":["price"]}}}

JSON syntax remains a separate check. Field lists use direct properties on explicit types, including Article, BreadcrumbList or custom types. Missing types do not trigger findings. Arrays, nested objects and @graph are visited to depth 64. Plain type names and schema.org type URLs work. No remote context expansion, @id resolution, full vocabulary validation, microdata or provider rich-result eligibility check is performed. Both options default off.

### Optional language policy

    {"languages":{"routes":{"/:locale/":{"ua":"uk","en":"en"},"/blog/:locale/":{"fr":"fr-CA"}},"overrides":{"/en/gateway":null,"/ua/help":"en"},"hreflang":true}}

The longest literal prefix before :locale selects a case-sensitive segment map. Unknown segments have no default. Exact pathname overrides ignore query strings and take precedence. A null value skips the optional checks for that page. Successful HTML pages with missing or mismatched lang are flagged. Invalid syntax has its own rule. Language tags use Intl.Locale normalization. A generic expected language accepts regional variants. Explicit region or script must match the route requirement.

The optional hreflang check reports conflicting URLs per normalized tag, including x-default. It compares languages only for observed successful HTML targets with valid lang. Generic tags are compatible with regional tags. It skips language comparison for x-default and makes no additional requests.
