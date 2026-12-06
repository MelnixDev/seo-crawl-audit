import { readFile } from "node:fs/promises";
import { parseTitleManifest, resolveConfig, verifyTitleManifest } from "@seo-crawl-audit/core";
import { scanConfig, type CliValues } from "./args.js";
import { requestFetch } from "./request-headers.js";

export async function verifyTitlesCommand(file: string | undefined, values: CliValues, signal?: AbortSignal): Promise<number> {
  if (!file) throw new Error("verify-titles requires a JSON manifest path");
  const manifest = parseTitleManifest(JSON.parse(await readFile(file, "utf8")));
  const config = resolveConfig(scanConfig(manifest.siteUrl, values));
  if (manifest.pages.length > 5000 && !values.all) {
    throw new Error("use --all to verify a manifest with more than 5,000 pages");
  }
  if ((values.pages || values["max-pages"]) && config.maxPages < manifest.pages.length) {
    throw new Error("page limit is smaller than the manifest; increase the limit to verify the complete list");
  }
  const result = await verifyTitleManifest(manifest, {
    concurrency: config.concurrency,
    delay: config.delay,
    timeout: config.timeout,
    maxResponseBytes: config.maxResponseBytes,
    maxRedirects: config.maxRedirects,
    respectRobots: config.respectRobots,
    fetch: requestFetch(values["headers-env"], manifest.siteUrl),
    ...(signal ? { signal } : {}),
  });
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(`Verified ${result.checked}/${result.total} titles. ${result.mismatches.length} mismatch(es), ${result.unverified.length} unverified.`);
    for (const row of result.mismatches) {
      console.log(`Mismatch ${row.url} (${row.reason})\n  Actual: ${JSON.stringify(row.actualTitle)}\n  Expected: ${JSON.stringify(row.expectedTitle)}`);
    }
    for (const row of result.unverified) console.log(`Unverified ${row.url} (${row.reason}${row.status ? `, HTTP ${row.status}` : ""})`);
  }
  if (signal?.aborted) return 130;
  if (result.unverified.length) return 2;
  return result.mismatches.length ? 1 : 0;
}
