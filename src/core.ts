import type { Case, Input, Report, Result, Suite, Verdict } from "./contract";

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function record(data: unknown, fields: string[]): Record<string, unknown> {
  check(data !== null && typeof data === "object" && !Array.isArray(data), "Expected an object");
  const proto = Object.getPrototypeOf(data);
  check((proto === Object.prototype || proto === null) &&
    Reflect.ownKeys(data).length === fields.length, "Unexpected object fields");
  const copy: Record<string, unknown> = {};
  for (const name of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(data, name);
    check(descriptor?.enumerable && "value" in descriptor, "Missing or invalid field");
    copy[name] = descriptor.value;
  }
  return copy;
}

function list(data: unknown, max: number): unknown[] {
  check(Array.isArray(data) && data.length <= max &&
    Reflect.ownKeys(data).length === data.length + 1, "Invalid list");
  return Array.from({ length: data.length }, (_, i) => {
    const item = Object.getOwnPropertyDescriptor(data, i);
    check(item?.enumerable && "value" in item, "Invalid list entry");
    return item.value;
  });
}

function string(data: unknown, max: number, empty = false): string {
  check(typeof data === "string" && data.length <= max && (empty || data.trim().length > 0),
    "Invalid string or length");
  return data;
}

function issueKey(value: unknown): string {
  const key = string(value, 80);
  check(/^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(key), "Invalid issue key");
  return key;
}

const fields = ["title", "rule", "input", "expected"];

export function validateCase(data: unknown): Case {
  const c = record(data, ["key", ...fields]);
  const { kind, value } = record(c.input, ["kind", "value"]);
  check(kind === "id" || kind === "text" || kind === "date" || kind === "empty",
    "Invalid input kind");
  const input: Input = { kind, value: string(value, 512, true) };
  check(kind !== "empty" || value === "", "Expected empty input");
  return {
    key: issueKey(c.key),
    title: string(c.title, 160),
    rule: string(c.rule, 512),
    input,
    expected: string(c.expected, 1026, true),
  };
}

// JSON.parse checks syntax but silently overwrites duplicate member names.
// Walk only object boundaries and complete string tokens in the valid JSON.
export function parseData(json: string): unknown {
  check(typeof json === "string" && json.length <= 4_194_304, "Invalid JSON size");
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error("Invalid JSON");
  }
  const stack: Set<string>[] = [];
  for (const [token] of json.matchAll(/[{}]|"(?:[^"\\]|\\[\s\S])*"\s*:?/g)) {
    if (token === "{") {
      check(stack.length < 8, "Invalid JSON depth");
      stack.push(new Set());
    } else if (token === "}") {
      stack.pop();
    } else if (token.endsWith(":")) {
      const name = JSON.parse(token.slice(0, -1));
      const names = stack[stack.length - 1];
      check(!names.has(name), "Duplicate JSON field");
      names.add(name);
    }
  }
  return data;
}

export function parseCase(key: string, json: string): Case {
  check(typeof json === "string" && json.length <= 16384, "Invalid case JSON size");
  return validateCase({ key, ...record(parseData(json), fields) });
}

function cleanCases(data: unknown): Case[] {
  const cases = list(data, 1000).map(validateCase);
  check(cases.length > 0, "Empty suite");
  check(new Set(cases.map(c => c.key)).size === cases.length, "Duplicate case key");
  return cases;
}

export function versionOf(cases: Case[]): string {
  // Fixed property order from validateCase, stable across issue search ordering.
  const canonical = JSON.stringify(cleanCases(cases).sort((a, b) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  // FNV-1a over UTF-16 code units for portable change detection only.
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < canonical.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(canonical.charCodeAt(i))) * 0x100000001b3n);
  }
  return "cz1-" + hash.toString(16).padStart(16, "0");
}

export function validateSuite(data: unknown): Suite {
  const suite = record(data, ["projectKey", "version", "cases"]);
  const projectKey = string(suite.projectKey, 64);
  check(/^[A-Z][A-Z0-9_]*$/.test(projectKey), "Invalid project key");
  const cases = cleanCases(suite.cases);
  check(cases.every(c => c.key.startsWith(projectKey + "-")), "Wrong project");
  return { projectKey, version: string(suite.version, 128), cases };
}

export function grade(suite: Suite, report: Report): Verdict {
  const { cases, version } = validateSuite(suite);
  const data = record(report, ["version", "revision", "observations"]);
  check(data.version === version, "Suite version mismatch");
  const revision = string(data.revision, 128);
  const keys = new Set(cases.map(c => c.key));
  const observed = new Map<string, string>();
  for (const entry of list(data.observations, 1000)) {
    const item = record(entry, ["key", "actual"]);
    const key = issueKey(item.key);
    check(keys.has(key), "Unknown observation key");
    check(!observed.has(key), "Duplicate observation key");
    observed.set(key, string(item.actual, 1026, true));
  }
  const rows = cases.map((c): Result => {
    const actual = observed.get(c.key) ?? null;
    return { ...c, actual, status: actual === null ? "untested" : actual === c.expected ? "pass" : "fail" };
  });
  const passed = rows.filter(row => row.status === "pass").length;
  const failed = rows.filter(row => row.status === "fail").length;
  const untested = rows.length - passed - failed;
  return { version, revision, rows, passed, failed, untested,
    status: failed ? "blocked" : untested ? "incomplete" : "passed" };
}
