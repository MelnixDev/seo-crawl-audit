import { demoCommand } from "./demo.js";
import { ENGINE_VERSION } from "@seo-crawl-audit/core";
import { loadConfig } from "@seo-crawl-audit/core/node";
import { parseCliArgs, withFileConfig } from "./args.js";
import { checkCommand, compareCommand, historyCommand, reportCommand, retryCommand, scanCommand, statusCommand } from "./commands.js";
import { initCommand } from "./init.js";
import { doctorCommand } from "./doctor.js";
import { verifyTitlesCommand } from "./verify-titles.js";

export { parseScanMenuSelection } from "./ui.js";

const HELP = `seo-audit ${ENGINE_VERSION}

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

export interface MainOptions {
  signal?: AbortSignal;
}

export async function main(
  args = process.argv.slice(2),
  options: MainOptions = {},
): Promise<number> {
  let parsed: ReturnType<typeof parseCliArgs>;
  try {
    parsed = parseCliArgs(args);
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}\n\n${HELP}`);
    return 2;
  }

  let { values } = parsed;
  const { positionals } = parsed;
  if (positionals[0] === "init") {
    if (values.help) {
      console.log(HELP);
      return 0;
    }
    if (values.version) {
      console.log(ENGINE_VERSION);
      return 0;
    }
    if (positionals.length > 2) {
      console.error(`Unexpected argument: ${positionals[2]}`);
      return 2;
    }
    try {
      return await initCommand(positionals[1], values);
    } catch (error) {
      console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`);
      return 2;
    }
  }
  if (positionals[0] === "doctor") {
    if (positionals.length > 2) {
      console.error(`Unexpected argument: ${positionals[2]}`);
      return 2;
    }
    if (values.help) {
      console.log(HELP);
      return 0;
    }
    if (values.version) {
      console.log(ENGINE_VERSION);
      return 0;
    }
    try {
      return await doctorCommand(positionals[1], values, options.signal);
    } catch (error) {
      console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`);
      return options.signal?.aborted ? 130 : 2;
    }
  }
  if (positionals[0] === "agent-init") {
    if (positionals.length > 1) {
      console.error(`Unexpected argument: ${positionals[1]}`);
      return 2;
    }
    if (values.help) { console.log(HELP); return 0; }
    if (values.version) { console.log(ENGINE_VERSION); return 0; }
    try {
      const { agentInitCommand } = await import("./agent-init.js");
      return await agentInitCommand(values);
    }
    catch (error) { console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`); return 2; }
  }
  if (positionals[0] === "status") {
    if (positionals.length > 2) {
      console.error(`Unexpected argument: ${positionals[2]}`);
      return 2;
    }
    if (values.help) { console.log(HELP); return 0; }
    if (values.version) { console.log(ENGINE_VERSION); return 0; }
    try { return await statusCommand(positionals[1], values); }
    catch (error) { console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`); return 2; }
  }
  if (positionals[0] === "demo") {
    if (values.help) { console.log(HELP); return 0; }
    if (values.version) { console.log(ENGINE_VERSION); return 0; }
    if (positionals.length > 1) {
      console.error(`Unexpected argument: ${positionals[1]}`);
      return 2;
    }
    try {
      return await demoCommand(values, options.signal);
    } catch (error) {
      console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`);
      return options.signal?.aborted ? 130 : 2;
    }
  }
  if (positionals[0] === "serve") {
    if (positionals.length > 2) { console.error(`Unexpected argument: ${positionals[2]}`); return 2; }
    if (values.help) { console.log(HELP); return 0; }
    const port = values.port === undefined ? 4179 : Number.parseInt(values.port, 10);
    if (!Number.isInteger(port) || port < 0 || port > 65_535) { console.error("seo-audit: --port must be an integer between 0 and 65535"); return 2; }
    const initialUrl = positionals[1];
    if (initialUrl) {
      try {
        const parsedUrl = new URL(initialUrl);
        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") throw new Error("unsupported protocol");
      } catch {
        console.error("seo-audit: serve URL must be a complete http:// or https:// URL");
        return 2;
      }
    }
    try {
      const { serveCommand } = await import("./server.js");
      return await serveCommand(port, options.signal, {
        openBrowser: !values["no-open"],
        ...(initialUrl ? { initialUrl } : {}),
      });
    }
    catch (error) { console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`); return 2; }
  }
  try {
    values = withFileConfig(values, await loadConfig(values.config));
  } catch (error) {
    console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }

  if (values.version) {
    console.log(ENGINE_VERSION);
    return 0;
  }
  if (values.help || positionals.length === 0) {
    console.log(HELP);
    return 0;
  }

  let [command, url, ...extra] = positionals;
  if (command && /^https?:\/\//i.test(command)) {
    extra = positionals.slice(1);
    url = command;
    command = "scan";
  }
  if ((command === "scan" || command === "check") && !url && values.__config?.url) {
    url = values.__config.url;
  }
  if (extra.length > 0 && command !== "retry") {
    console.error(`Unexpected argument: ${extra[0]}`);
    return 2;
  }

  try {
    if (command === "retry") return await retryCommand([...(url ? [url] : []), ...extra], values, options.signal);
    if (values.status !== undefined || values["retry-network-errors"] !== undefined) throw new Error("retry filters require the retry command");
    if (command === "verify-titles") return await verifyTitlesCommand(url, values, options.signal);
    if (command === "scan") return await scanCommand(url, values, options.signal);
    if (command === "check") return await checkCommand(url, values, options.signal);
    if (command === "compare") return await compareCommand(values, options.signal);
    if (command === "history") return await historyCommand(url, values);
    if (command === "report") return await reportCommand(url, values);
    console.error(`Unknown command: ${String(command)}\n\n${HELP}`);
    return 2;
  } catch (error) {
    console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`);
    return options.signal?.aborted ? 130 : 2;
  }
}
