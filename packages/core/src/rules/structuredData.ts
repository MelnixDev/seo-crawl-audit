import type { Issue, PageSnapshot, ScanConfigV1 } from "../types.js";
import { createIssue } from "./registry.js";

type Node = Record<string, unknown>;
function node(value: unknown): value is Node {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function present(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(item => !Array.isArray(item) && present(item));
  if (node(value)) return Object.keys(value).length > 0;
  return value != null && (typeof value !== "string" || !!value.trim());
}
function types(item: Node): string[] {
  const raw = item["@type"];
  return [...new Set((Array.isArray(raw) ? raw : [raw]).filter((t): t is string => typeof t === "string")
    .map(t => t.replace(/^https?:\/\/schema\.org\//, "")))];
}

export function structuredDataIssues(page: PageSnapshot, policy: NonNullable<ScanConfigV1["structuredData"]>): Issue[] {
  const issues: Issue[] = [];
  function report(path: string, type: string, expected: string, field = false) {
    const actual = { path, type, expected };
    issues.push(createIssue(field ? "structured-field-missing" : "invalid-faq-structure", page.url,
      field ? "Configured JSON-LD field is missing or empty" : "Review the inline FAQ structure", { actual }, actual));
  }
  function check(value: unknown, path: string, type: "Question" | "Answer") {
    if (Array.isArray(value) && value.length) {
      value.forEach((v, i) => { if (!Array.isArray(v)) check(v, path + "[" + i + "]", type); });
      return;
    }
    if (node(value) && value["@id"] && !value["@type"]) return;
    if (!node(value) || !types(value).includes(type)) return report(path, "FAQPage", type);
    const field = type === "Question" ? "name" : "text";
    const text = value[field];
    const valid = (Array.isArray(text) ? text : [text]).some(v =>
      typeof v === "string" ? !!v.trim() : node(v) && typeof v["@value"] === "string" && !!v["@value"].trim());
    if (!valid) report(path + "." + field, type, "Text");
    if (type === "Question") check(value.acceptedAnswer, path + ".acceptedAnswer", "Answer");
  }
  function walk(value: unknown, path: string, depth: number) {
    if (depth > 64) return;
    if (Array.isArray(value)) {
      value.forEach((child, i) => walk(child, path + "[" + i + "]", depth + 1));
      return;
    }
    if (!node(value)) return;
    const context = value["@context"];
    if (typeof context === "string" && !/^https?:\/\/schema\.org\/?$/i.test(context)) return;
    for (const type of types(value)) {
      if (type === "FAQPage" && policy.faq) check(value.mainEntity, path + ".mainEntity", "Question");
      if (!policy.required || !Object.hasOwn(policy.required, type)) continue;
      for (const field of policy.required[type]!) {
        if (!Object.hasOwn(value, field) || !present(value[field])) report(path + "." + field, type, field, true);
      }
    }
    for (const [key, child] of Object.entries(value)) {
      if (key !== "@context") walk(child, path + (/^@?\w+$/.test(key) ? "." + key : "[" + JSON.stringify(key) + "]"), depth + 1);
    }
  }
  page.jsonLd.forEach((block, i) => { if (block.valid) walk(block.value, "jsonLd[" + i + "]", 0); });
  return issues;
}
