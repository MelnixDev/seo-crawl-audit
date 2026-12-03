import { createHash } from "node:crypto";

const HEADER_ORIGINS_ENV = "SEO_AUDIT_MCP_HEADER_ORIGINS";

function configuredHeaderOrigin(variableName: string): string {
  const invalidMapping = `${HEADER_ORIGINS_ENV} must contain a JSON object mapping header variables to HTTP(S) origins`;
  let origins: unknown;
  try { origins = JSON.parse(process.env[HEADER_ORIGINS_ENV] ?? "{}"); }
  catch { throw new Error(invalidMapping); }
  if (!origins || typeof origins !== "object" || Array.isArray(origins)) throw new Error(invalidMapping);
  if (!Object.hasOwn(origins, variableName)) {
    throw new Error(`no allowed origin configured for ${variableName} in ${HEADER_ORIGINS_ENV}`);
  }

  const value = (origins as Record<string, unknown>)[variableName];
  if (typeof value !== "string" || !URL.canParse(value)) throw new Error(invalidMapping);
  const url = new URL(value);
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.href !== `${url.origin}/`) {
    throw new Error(invalidMapping);
  }
  return url.origin;
}

export function headersFromEnvironment(variableName: string | undefined): Record<string, string> {
  if (!variableName) return {};
  const encoded = process.env[variableName];
  if (!encoded) throw new Error(`environment variable ${variableName} is empty or missing`);
  let parsed: unknown;
  try { parsed = JSON.parse(encoded); }
  catch (error) { throw new Error(`environment variable ${variableName} must contain a JSON object`, { cause: error }); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`environment variable ${variableName} must contain a JSON object`);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(parsed)) {
    if (typeof value !== "string") throw new Error(`header ${name} in ${variableName} must be a string`);
    try { new Headers({ [name]: value }); }
    catch { throw new Error(`header ${name} in ${variableName} is invalid`); }
    headers[name] = value;
  }
  return headers;
}

export function requestFetch(variableName: string | undefined, targetUrl: string, baseFetch: typeof globalThis.fetch = globalThis.fetch): typeof globalThis.fetch {
  if (!variableName) return baseFetch;
  const allowedOrigin = configuredHeaderOrigin(variableName);
  if (new URL(targetUrl).origin !== allowedOrigin) {
    throw new Error(`target origin is not allowed for ${variableName} in ${HEADER_ORIGINS_ENV}`);
  }
  const headers = headersFromEnvironment(variableName);
  if (Object.keys(headers).length === 0) return baseFetch;
  return (input, init) => {
    const requestUrl = input instanceof Request ? input.url : String(input);
    if (new URL(requestUrl).origin !== allowedOrigin) return baseFetch(input, init);
    const merged = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => merged.set(name, value));
    for (const [name, value] of Object.entries(headers)) merged.set(name, value);
    return baseFetch(input, { ...init, headers: merged });
  };
}

export function authenticatedCheckpointPath(path: string, variableName: string | undefined): string {
  if (!variableName) return path;
  const profile = createHash("sha256").update(variableName).digest("hex").slice(0, 12);
  return path.endsWith(".ndjson") ? `${path.slice(0, -7)}.auth-${profile}.ndjson` : `${path}.auth-${profile}`;
}
