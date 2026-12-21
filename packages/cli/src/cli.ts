import { demoCommand } from "./demo.js";
import { ENGINE_VERSION } from "@seo-crawl-audit/core";
import { loadConfig } from "@seo-crawl-audit/core/node";
import { parseCliArgs, withFileConfig } from "./args.js";
import { checkCommand, compareCommand, historyCommand, reportCommand, retryCommand, scanCommand, statusCommand } from "./commands.js";
import { doctorCommand } from "./doctor.js";
import { verifyTitlesCommand } from "./verify-titles.js";

export { parseScanMenuSelection } from "./ui.js";

async function help(): Promise<string> {
  const { helpText } = await import("./help.js");
  return helpText(ENGINE_VERSION);
}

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
    console.error(`${error instanceof Error ? error.message : String(error)}\n\n${await help()}`);
    return 2;
  }

  let { values } = parsed;
  const { positionals } = parsed;
  if (positionals[0] === "init") {
    if (values.help) {
      console.log(await help());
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
      const { initCommand } = await import("./init.js");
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
      console.log(await help());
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
    if (values.help) { console.log(await help()); return 0; }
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
    if (values.help) { console.log(await help()); return 0; }
    if (values.version) { console.log(ENGINE_VERSION); return 0; }
    try { return await statusCommand(positionals[1], values); }
    catch (error) { console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`); return 2; }
  }
  if (positionals[0] === "demo") {
    if (values.help) { console.log(await help()); return 0; }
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
    if (values.help) { console.log(await help()); return 0; }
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
    console.log(await help());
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
    console.error(`Unknown command: ${String(command)}\n\n${await help()}`);
    return 2;
  } catch (error) {
    console.error(`seo-audit: ${error instanceof Error ? error.message : String(error)}`);
    return options.signal?.aborted ? 130 : 2;
  }
}
