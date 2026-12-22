import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import type { Suite, Verdict } from "../src/contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  find_customer_regressions as find, get_reproduction_case as reproduce,
  get_customer_contracts as contracts, get_change_verdict as snapshot,
  report_test_results as submit, handler,
} from "../src/backend";
import { versionOf } from "../src/core";

const mock = vi.hoisted(() => ({
  jira: vi.fn(), get: vi.fn(), set: vi.fn(), asUser: vi.fn(),
}));
vi.mock("@forge/api", () => ({
  default: { asUser: mock.asUser }, route: String.raw,
}));
vi.mock("@forge/kvs", () => ({ kvs: { get: mock.get, set: mock.set } }));

const project = { projectKey: "CZ" };
const user = { principal: { accountId: "private-caller" } };
const other = { principal: { accountId: "second-caller" } };
const data = {
  title: "Leading zeros", rule: "Keep digits", input: { kind: "id" as const, value: "001" }, expected: "001",
};
const item = { key: "CZ-1", ...data };
const suite = { ...project, cases: [item], version: versionOf([item]) };
const observation = { key: item.key, actual: "001" };
const report = { version: suite.version, revision: "abc123", observations: [observation] };
const submission = { ...project, reportJson: JSON.stringify(report) };

function issue(key = item.key, json = JSON.stringify(data)) {
  const block = { type: "codeBlock", attrs: { language: "json" }, content: [{ type: "text", text: json }] };
  return { key, fields: {
    project: { key: key.split("-")[0] }, status: { statusCategory: { key: "done" } },
    labels: ["cz-case"], description: { type: "doc", version: 1, content: [block] },
    summary: "private-summary", comment: "private-comment", reporter: { accountId: "private-id" },
  } };
}
function search(issues: unknown[], extras = {}) {
  mock.jira.mockResolvedValue({ ok: true, json: async () => ({ isLast: true, issues, ...extras }) });
}
const store = new Map<string, unknown>();
beforeEach(() => {
  vi.resetAllMocks();
  store.clear();
  mock.asUser.mockReturnValue({ requestJira: mock.jira });
  mock.get.mockImplementation(async key => structuredClone(store.get(key)));
  mock.set.mockImplementation(async (key, value) => { store.set(key, structuredClone(value)); });
  search([issue()]);
});

describe("Forge invocation and Jira boundaries", () => {
  it("uses direct inputs, minimal fields and a fresh user search for every tool", async () => {
    expect(await find(project, user)).toEqual([{ key: item.key, title: data.title }]);
    expect(await reproduce({ ...project, issueKey: item.key }, user)).toEqual(item);
    expect(await contracts(project, user)).toEqual(suite);
    const verdict = await submit(submission, user);
    expect(verdict.status).toBe("passed");
    expect(await snapshot(project, user)).toEqual({ suite, latest: verdict });
    expect(mock.asUser).toHaveBeenCalledTimes(5);
    expect(mock.jira).toHaveBeenCalledTimes(5);
    for (const [path, init] of mock.jira.mock.calls) {
      expect(path).toBe("/rest/api/3/search/jql");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body)).toEqual({
        jql: 'project = "CZ" AND statusCategory = Done AND labels = "cz-case" ORDER BY key ASC',
        fields: ["description", "project", "status", "labels"], maxResults: 30,
      });
    }
    expect(JSON.stringify(mock.set.mock.calls)).not.toContain("private-");
  });

  it("requires runtime identity and rejects forged inputs and JQL", async () => {
    const forged = { ...project, context: user, accountId: "fake" };
    await expect(snapshot(forged, {})).rejects.toThrow(/Authenticated/);
    await expect(snapshot(forged, user)).rejects.toThrow();
    await expect(contracts(project, { principal: { accountId: " " } })).rejects.toThrow();
    await expect(contracts({ projectKey: 'CZ" OR project = "B' }, user)).rejects.toThrow();
    expect(mock.jira).not.toHaveBeenCalled();
    await expect(reproduce({ ...project, issueKey: "B-1" }, user)).rejects.toThrow();
  });

  it("uses the real resolver's principal and requires the Jira page project for both calls", async () => {
    const invoke = (functionKey: string, payload: object, key: string, runtime = {}) =>
      handler({ call: { functionKey, payload }, context: {
        extension: { project: { key } }, accountId: "spoofed",
      } }, runtime);
    await expect(invoke("getSnapshot", project, "CZ")).rejects.toThrow(/Authenticated/);
    await expect(invoke("getSnapshot", project, "ZZ", user)).rejects.toThrow(/mismatch/);
    await expect(invoke("report", submission, "ZZ", user)).rejects.toThrow(/mismatch/);
    expect(mock.jira).not.toHaveBeenCalled();
    const latest = await invoke("report", submission, "CZ", user);
    expect(await invoke("getSnapshot", project, "CZ", user)).toEqual({ suite, latest });
    expect((await snapshot(project, user)).latest).toEqual(latest);
    expect((await snapshot(project, other)).latest).toBeNull();
  });

  it.each([401, 403, 429, 500])("never serves stored data after Jira HTTP %i", async status => {
    await submit(submission, user);
    mock.jira.mockResolvedValue({ ok: false, status, json: () => ({ issues: [issue()], isLast: true }) });
    await expect(snapshot(project, user)).rejects.toThrow(/Jira search failed/);
    expect(mock.get).not.toHaveBeenCalled();
  });

  it.each([{ isLast: false }, { isLast: undefined }, { nextPageToken: "next" }, { total: 2 },
    { startAt: 1 }, { warningMessages: ["partial"] }, { issues: null }])("rejects incomplete pages %j", async extras => {
    search([issue()], extras);
    await expect(snapshot(project, user)).rejects.toThrow(/Incomplete/);
    expect(mock.get).not.toHaveBeenCalled();
  });

  it("accepts 30 unique cases and rejects overflow, duplicate, empty and cross-project results", async () => {
    const issues = Array.from({ length: 30 }, (_, i) => issue("CZ-" + (i + 1)));
    search(issues);
    expect((await contracts(project, user)).cases).toHaveLength(30);
    for (const invalid of [[...issues, issue("CZ-31")], [issue(), issue()], [], [issue("ABC-1")]]) {
      search(invalid);
      await expect(contracts(project, user)).rejects.toThrow();
    }
  });

  it("ignores the Jira editor’s empty caret paragraph after a code block", async () => {
    const fixture = issue();
    const description = fixture.fields.description;
    search([{ ...fixture, fields: { ...fixture.fields, description: {
      ...description, content: [...description.content, {type:"paragraph", attrs:{localId:"auto"}}],
    } } }]);
    expect(await contracts(project, user)).toEqual(suite);
  });

  it("accepts editor metadata and whitespace without passing them into contract values", async () => {
    const fixture = issue();
    const description = fixture.fields.description;
    const block = description.content[0];
    search([{ ...fixture, fields: { ...fixture.fields, description: {
      ...description, attrs: { localId: "editor" }, content: [
        { ...block, attrs: { uniqueId: "editor" }, content: [{ ...block.content[0], marks: [] }] },
        { type: "paragraph", content: [{ type: "text", text: " " }] },
      ],
    } } }]);
    expect(await contracts(project, user)).toEqual(suite);
  });

  it("reports a bad case by key without exposing the source description", async () => {
    search([issue("CZ-42", "private-content")]);
    expect(await handler({ call: { functionKey: "getSnapshot", payload: project },
      context: { extension: { project: { key: "CZ" } } } }, user))
      .toEqual({ problem: "CZ-42 contains invalid JSON. Check quotes and punctuation." });
  });

  it("rejects the whole suite for an uncurated issue or hidden ADF content", async () => {
    const fields = issue().fields;
    const doc = fields.description;
    const block = doc.content[0];
    for (const patch of [
      { labels: [] }, { project: { key: "WRONG" } }, { status: { statusCategory: { key: "new" } } },
      { description: "private" }, { description: { ...doc, content: [block, { type: "paragraph", content: [{type: "text", text: "sensitive"}] }] } },
      { description: { ...doc, content: [{ ...block, content: [{ ...block.content[0], marks: [{}] }] }] } },
    ]) {
      search([issue(), { key: "CZ-2", fields: { ...fields, ...patch } }]);
      await expect(find(project, user)).rejects.toThrow();
    }
  });

  it.each(["{broken", '{"title":"secret",' + JSON.stringify(data).slice(1),
    JSON.stringify({ ...data, accountId: "secret" }), JSON.stringify({ ...data, title: "foo@example.com" }),
    JSON.stringify({ ...data, expected: "712020:12345678-1234-1234-1234-123456789abc" }),
    JSON.stringify({ ...data, input: { kind: "unknown", value: "" } })])("rejects unsafe case JSON %#", async json => {
    search([issue(item.key, json)]);
    await expect(contracts(project, user)).rejects.toThrow();
  });
});

describe("latest report", () => {
  it("isolates callers, projects and suites and overwrites only the matching report", async () => {
    await submit(submission, user);
    expect((await snapshot({ ...project, context: user }, other)).latest).toBeNull();
    search([issue("ZZ-1")]);
    expect((await snapshot({ projectKey: "ZZ" }, user)).latest).toBeNull();
    search([issue(item.key, JSON.stringify({ ...data, rule: "Changed" }))]);
    expect((await snapshot(project, user)).latest).toBeNull();
    await expect(submit(submission, user)).rejects.toThrow(/version/);
    search([issue()]);
    const updated = { ...report, revision: "abc124", observations: [] };
    await submit({ ...project, reportJson: JSON.stringify(updated) }, user);
    expect((await snapshot(project, user)).latest).toMatchObject({ revision: "abc124", status: "incomplete" });
    expect(store.size).toBe(1);
  });

  it("does not reveal cases that became hidden even when storage returns an old entry", async () => {
    search([issue(), issue("CZ-2")]);
    const before = await contracts(project, user);
    await submit({ ...project, reportJson: JSON.stringify({ ...report, version: before.version }) }, user);
    search([issue()]);
    mock.get.mockResolvedValueOnce({ suite: { ...before, version: suite.version }, report });
    expect(await snapshot(project, user)).toEqual({ suite, latest: null });
  });

  it("regrades observations and ignores previously computed verdicts", async () => {
    mock.get.mockResolvedValue({ suite, report: { ...report, observations: [{ key: item.key, actual: "1" }] },
      latest: { status: "passed" } });
    expect((await snapshot(project, user)).latest).toMatchObject({ status: "blocked", failed: 1 });
  });

  it.each(["bad", "null", '{"revision":"hidden",' + submission.reportJson.slice(1),
    ...[{ observations: [observation, observation] }, { observations: [{ key: "CZ-2", actual: "1" }] },
      { observations: [{ ...observation, actual: "name@example.org" }] }, { extra: 1 },
      { observations: [{ ...observation, actual: 1 }] }].map(change => JSON.stringify({ ...report, ...change }))])(
    "rejects invalid reports before writing %#", async reportJson => {
      await expect(submit({ ...project, reportJson }, user)).rejects.toThrow();
      expect(mock.set).not.toHaveBeenCalled();
    });

  it("propagates storage failures", async () => {
    mock.set.mockRejectedValueOnce(new Error("write unavailable"));
    await expect(submit(submission, user)).rejects.toThrow(/write unavailable/);
    mock.get.mockRejectedValueOnce(new Error("read unavailable"));
    await expect(snapshot(project, user)).rejects.toThrow(/read unavailable/);
  });
});

it("reproduces both Jira page verdicts through all five action handlers and the local CSV runner", async () => {
  // The suite and verdicts came from the development page. Only Jira and KVS are mocked here.
  const exported: { suite: Suite; previous: Verdict; verdict: Verdict } =
    JSON.parse(readFileSync("evidence/forge.json", "utf8"));
  const { suite: original } = exported;
  const request = { projectKey: original.projectKey };
  search(original.cases.map(({ key, ...fields }) => issue(key, JSON.stringify(fields))));
  expect(await find(request, user)).toEqual(original.cases.map(({ key, title }) => ({ key, title })));
  for (const c of original.cases) {
    expect(await reproduce({ ...request, issueKey: c.key }, user)).toEqual(c);
  }
  const current = await contracts(request, user);
  expect(current).toEqual(original);
  expect(current).toEqual(JSON.parse(readFileSync("evidence/suite.json", "utf8")));
  for (const revision of ["before", "after"]) {
    const reportJson = execFileSync(process.execPath, ["client/run.mts", "--suite", "-", "--sample", revision],
      { input: JSON.stringify(current), encoding: "utf8", timeout: 5000, stdio: "pipe" });
    expect(JSON.parse(reportJson)).toEqual(JSON.parse(readFileSync("evidence/" + revision + ".json", "utf8")));
    const latest = revision === "before" ? exported.previous : exported.verdict;
    expect(await submit({ ...request, reportJson }, user)).toEqual(latest);
    expect(await snapshot(request, user)).toEqual({ suite: current, latest });
    expect((await snapshot(request, other)).latest).toBeNull();
  }
  expect(store.size).toBe(1);
});
