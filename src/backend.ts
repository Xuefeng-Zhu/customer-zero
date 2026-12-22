import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { kvs } from "@forge/kvs";
import Resolver from "@forge/resolver";
import type { Report, Snapshot, Suite, Verdict } from "./contract";
import { grade, parseData } from "./core";
import { CaseError, checkRedacted, visibleSuite } from "./server/jira";

type Project = { projectKey: string; context?: unknown };
type Submission = Project & { reportJson: string };
type Reproduction = Project & { issueKey: string };
// Forge supplies the runtime context separately from direct action inputs.
type Invocation = { accountId?: string; principal?: { accountId?: string } };
type Stored = { suite: Suite; report: Report };

function caller(context: Invocation): string {
  const id = context?.principal?.accountId ?? context?.accountId;
  if (typeof id !== "string" || !id.trim() || id !== id.trim()) {
    throw new Error("Authenticated Forge user required.");
  }
  return id;
}

async function load(payload: Project, context: Invocation, extra?: "issueKey" | "reportJson") {
  const id = caller(context);
  // Rovo may attach context metadata to direct inputs. Ignore it entirely.
  if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
      !Object.hasOwn(payload, "projectKey") || (extra && !Object.hasOwn(payload, extra)) ||
      Reflect.ownKeys(payload).some(k => k !== "projectKey" && k !== "context" && k !== extra)) {
    throw new Error("Invalid action inputs.");
  }
  return { id, suite: await visibleSuite(payload.projectKey) };
}

function storageKey(id: string, suite: Suite) {
  // KVS is installation-scoped. Never put a raw principal in a key or value.
  const scope = JSON.stringify([id, suite.projectKey, suite.version, suite.cases]);
  return "cz:v1:" + createHash("sha256").update(scope).digest("hex");
}

function evaluate(suite: Suite, report: Report): Verdict {
  const verdict = grade(suite, report);
  checkRedacted(verdict.revision, ...report.observations.map(item => item.actual));
  return verdict;
}

export async function get_customer_contracts(payload: Project, context: Invocation): Promise<Suite> {
  return (await load(payload, context)).suite;
}

export async function find_customer_regressions(payload: Project, context: Invocation) {
  const suite = await get_customer_contracts(payload, context);
  return suite.cases.map(({ key, title }) => ({ key, title }));
}

export async function get_reproduction_case(payload: Reproduction, context: Invocation) {
  const { suite } = await load(payload, context, "issueKey");
  const item = suite.cases.find(c => c.key === payload.issueKey);
  if (!item) throw new Error("Case unavailable in this project.");
  return item;
}

export async function report_test_results(payload: Submission, context: Invocation): Promise<Verdict> {
  const { id, suite } = await load(payload, context, "reportJson");
  const report = parseData(payload.reportJson) as Report;
  const verdict = evaluate(suite, report);
  const stored: Stored = { suite, report };
  if (Buffer.byteLength(JSON.stringify(stored)) > 230_000) {
    throw new Error("Suite and report exceed the storage limit.");
  }
  await kvs.set(storageKey(id, suite), stored);
  return verdict;
}

export async function get_change_verdict(payload: Project, context: Invocation): Promise<Snapshot> {
  const { id, suite } = await load(payload, context);
  const stored = await kvs.get<Stored>(storageKey(id, suite));
  if (!stored || !isDeepStrictEqual(stored.suite, suite)) return { suite, latest: null };
  return { suite, latest: evaluate(suite, stored.report) };
}

const resolver = new Resolver();
function pageContext(payload: Project, context: { accountId?: string; extension?: { project?: { key?: string } } }): Invocation {
  const project = context.extension?.project?.key;
  if (!project || project !== payload?.projectKey) throw new Error("Jira project context mismatch.");
  // @forge/resolver sets accountId from backendRuntimePayload.principal.
  return { principal: { accountId: context.accountId } };
}
// Return only known, actionable messages to the project page. Never surface response bodies.
resolver.define<Project, Snapshot | { problem: string }>("getSnapshot", async ({ payload, context }) => {
  const actor = pageContext(payload, context);
  caller(actor);
  try {
    return await get_change_verdict(payload, actor);
  } catch (e) {
    if (e instanceof CaseError) return { problem: e.message };
    const message = e instanceof Error ? e.message : "";
    if (message.startsWith("No visible Done")) return { problem: "No visible Done issues with the cz-case label. See Setup to add a case, then retry." };
    if (message.startsWith("Jira search failed")) return { problem: "Jira search failed. Check project access and try again." };
    if (message.startsWith("Incomplete Jira")) return { problem: "Jira returned a partial result. Use at most 30 cases and check project permissions." };
    if (message === "Invalid action inputs.") return { problem: "Unexpected project inputs. Reopen the project page." };
    if (/^(Invalid |Use only redacted|Unexpected |Missing |Duplicate |Expected )/.test(message))
      return { problem: "Check the cz-case descriptions. Use one JSON code block per issue and only synthetic or redacted values." };
    return { problem: "Couldn't read the last report. Refresh the app and check Forge storage availability." };
  }
});
resolver.define<Submission, Verdict>("report", ({ payload, context }) =>
  report_test_results(payload, pageContext(payload, context)));
export const handler = resolver.getDefinitions();
