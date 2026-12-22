import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { grade } from "../src/core";
import { runSample, sampleSuite as suite } from "../src/sample";
import { difference, preview, unreported } from "../src/ui/model";
import { Workbench } from "../src/ui/Workbench";
import { fetchCases, saveReport } from "../src/ui/forge";

const before = runSample("before");
const after = runSample("after");
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@forge/bridge", () => ({
  invoke, view: { getContext: async () => ({ extension: { project: { key: "SUP" } } }) },
}));
afterEach(() => { vi.unstubAllGlobals(); invoke.mockReset(); });

it("renders real sample evidence, including missing digits and previous results", () => {
  const previous = grade(suite, before);
  expect(previous.rows.filter(r => r.status === "fail").map(r => r.key)).toEqual(["SUP-1842", "SUP-3291"]);
  const render = (fixed: boolean) => renderToStaticMarkup(createElement(Workbench, {
    suite, source: "Synthetic sample", verdict: fixed ? grade(suite, after) : previous,
    previous: fixed ? previous : undefined,
  }));
  const initial = render(false);
  for (const row of suite.cases) expect(initial).toContain(row.key);
  expect(initial).toContain("2 regressions");
  expect(initial).toContain("4/6 passed");
  expect(initial).toContain("<mark>000</mark>");
  expect(initial).not.toContain("Open in Jira");
  expect(render(true)).toContain("6/6 passed");
  expect(render(true)).toContain("Previously 4/6");
});

it("keeps missing observations distinct from observed empty strings", () => {
  const empty = suite.cases.find(c => c.input.kind === "empty")!;
  expect(unreported(suite).rows.every(r => r.actual === null && r.status === "untested")).toBe(true);
  const observations = [{ key: empty.key, actual: "" }];
  expect(preview(suite, JSON.stringify({ ...before, observations }))).toMatchObject({ passed: 1, untested: 5 });
  expect(difference("a😀b", "a😁b").map(p => p[1])).toEqual(["😀", "😁"]);
});

it("rejects stale, ambiguous and duplicate observations before saving", () => {
  expect(() => preview(suite, JSON.stringify({ ...before, version: "old" }))).toThrow(/version/);
  expect(() => preview(suite, JSON.stringify({ ...before, observations: before.observations.concat(before.observations) }))).toThrow(/unique/);
  expect(() => preview(suite, '{"revision":"old","revision":"new"}')).toThrow(/duplicate/);
  expect(invoke).not.toHaveBeenCalled();
});

it("avoids bridge calls offline and on a project mismatch", async () => {
  vi.stubGlobal("window", { top: {} });
  await expect(fetchCases()).rejects.toThrow(/offline/);
  vi.stubGlobal("window", { top: {}, __bridge: { callBridge: vi.fn() } });
  await expect(fetchCases("WRONG")).rejects.toThrow(/current Jira project/);
  expect(invoke).not.toHaveBeenCalled();
});

it("uses the current Forge project and direct resolver return values", async () => {
  vi.stubGlobal("window", { top: {}, __bridge: { callBridge: vi.fn() } });
  const snapshot = { suite, latest: null };
  const verdict = grade(suite, after);
  invoke.mockResolvedValueOnce(snapshot).mockResolvedValueOnce(verdict);
  expect(await fetchCases()).toEqual(snapshot);
  const reportJson = JSON.stringify(after);
  expect(await saveReport("SUP", suite.version, reportJson)).toEqual(verdict);
  expect(invoke.mock.calls).toEqual([
    ["getSnapshot", { projectKey: "SUP" }], ["report", { projectKey: "SUP", reportJson }],
  ]);
});
