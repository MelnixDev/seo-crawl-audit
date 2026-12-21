export function helpText(version: string): string {
  return `seo-audit ${version}

Local-first SEO crawler, audit, and regression checker.

Usage:
  seo-audit <url> [options]
  seo-audit scan <url> [options]
  seo-audit retry <snapshot...> [--status 503] [--all] [options]
  seo-audit check [url] [options]
  seo-audit verify-titles <manifest.json> [--all] [--json]
  seo-audit compare --production <url> --preview <url> [options]
  seo-audit demo [--directory <new-directory>] [--no-open]
  seo-audit history [url] [options]
  seo-audit status [snapshot] [options]
  seo-audit report [baseline] [options]
  seo-audit init [url] [options]
  seo-audit doctor [url] [options]
  seo-audit agent-init [options]
  seo-audit mcp
  seo-audit serve [url] [--port 4179] [--no-open]

Commands:
  <url>   Shortcut for scan.
  scan    Crawl a site and save its SEO baseline.
  retry   Recheck only HTTP/network failures from saved snapshots; no discovery.
  check   Crawl again and compare with a saved baseline.
  verify-titles  Compare each URL in a manifest with its expected HTML title.
  compare Compare a production site with a preview deployment.
  demo    Run an offline production-to-preview comparison and open its report.
  history View local scan trends or compare two saved history snapshots.
  status  Inspect the local snapshot and resumable checkpoint.
  report  Generate HTML from an existing baseline without crawling.
  init    Create a safe local config and optional GitHub workflow.
  doctor  Diagnose runtime, config, storage, and site connectivity.
  agent-init  Install project-scoped MCP configuration and agent skill files.
  mcp     Start the local STDIO MCP server for coding agents.
  serve   Start the local browser interface on 127.0.0.1.

Options:
  --baseline <file>       Baseline file for check (default: .seo-audit.json)
  --status <codes>        Retry only these previous HTTP errors, e.g. 429,503
  --retry-network-errors Include network failures with a status-filtered retry
  --config <file>         Configuration file (default: seo-audit.config.json)
  --output <file>         Output file for scan (default: .seo-audit.json)
  --report <file>         HTML report path (default: seo-audit-report.html)
  --no-report             Do not generate the automatic HTML report
  --no-cache              Disable scan checkpoint caching and resume
  --pages <number>        Scan an exact number of pages
  --all                   Scan the full sitemap or confirm a title manifest over 5,000 URLs
  --max-pages <number>    Deprecated alias for --pages
  --concurrency <number>  Concurrent requests (default: 5)
  --delay <ms>            Delay between request starts (default: 100)
  --timeout <ms>          Request timeout in milliseconds (default: 10000)
  --sitemap <url>         Seed the crawl from a sitemap or sitemap index
  --no-sitemap            Skip sitemap discovery and crawl internal links
  --include-query         Treat query-string URLs as separate pages
  --trailing-slash <mode> Preserve URL paths (default: preserve), or opt into strip
  --ignore-robots         Crawl URLs disallowed by robots.txt
  --strict                Fail check on warnings as well as errors
  --headers-env <name>    Read target request headers from a JSON environment variable
  --production <url>      Production URL for compare
  --preview <url>         Preview deployment URL for compare
  --production-headers-env <name>
                           Read production request headers from a JSON environment variable
  --preview-headers-env <name>
                           Read preview request headers from a JSON environment variable
  --history-dir <path>     Local snapshot history directory
  --trend-limit <n>       Trend range: 20 (default), 50, or 100 saved runs
  --no-history            Do not save this scan to local history
  --from <snapshot>        Older history snapshot for an explicit comparison
  --to <snapshot>          Newer history snapshot for an explicit comparison
  --directory <path>       Project directory for init/doctor or new demo output directory
  --workflow <mode>        Init workflow: none, manual, scheduled, or pull-request
  --yes                    Accept safe init defaults without prompting
  --force                  Allow init to replace existing generated files
  --offline                Skip doctor network checks
  --platform <name>        Agent integration: codex, claude, opencode, or all
  --port <number>          Local UI port (default: 4179)
  --no-open                Do not open the local UI in the default browser
  --render <mode>          Page rendering: http (default) or playwright
  --json                  Print machine-readable command output
  --help                  Show this help
  --version               Show the version

Exit codes:
  0    No blocking regressions
  1    SEO regressions detected
  2    Invalid input or crawler failure
  130  Scan interrupted after saving partial results
`;
}
