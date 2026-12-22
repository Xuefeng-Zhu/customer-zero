import { describe, expect, it } from "vitest";
import { grade, parseCase, validateCase, versionOf } from "../src/core";
import { sampleSuite as suite, runSample } from "../src/sample";

const report = runSample("after");
const { key, ...body } = suite.cases[0];
const observation = report.observations[0];

describe("CSV contracts", () => {
  it("exercises the two legacy defects and repairs", () => {
    const before = grade(suite, runSample("before"));
    expect(before).toMatchObject({ passed: 4, failed: 2, untested: 0, status: "blocked" });
    expect(before.rows.filter(r => r.status === "fail").map(r => [r.key, r.actual]))
      .toEqual([["SUP-1842", "731"], ["SUP-3291", "2026-03-31"]]);
    expect(grade(suite, report)).toMatchObject({ passed: 6, status: "passed" });
  });

  it("serializes unseen input independently of the expected value", () => {
    const cases = [{ ...suite.cases[1], input: { kind: "text" as const, value: '雪"\r\n' }, expected: "wrong" }];
    const custom = { ...suite, version: versionOf(cases), cases };
    expect(runSample("after", custom).observations[0].actual).toBe('"雪""\r\n"');
  });

  it("preserves empty observations and prioritizes failures over gaps", () => {
    const empty = report.observations[3];
    const partial = grade(suite, { ...report, observations: [empty] });
    expect(partial).toMatchObject({ passed: 1, untested: 5, status: "incomplete" });
    expect(partial.rows[0]).toMatchObject({ actual: null, status: "untested" });
    expect(grade(suite, { ...report, observations: [{ key, actual: "000731 " }, empty] }))
      .toMatchObject({ status: "blocked", failed: 1, untested: 4 });
  });

  it("rejects invalid suites, stale reports and unknown or repeated observations", () => {
    for (const bad of [{ cases: [] }, { cases: [suite.cases[0], suite.cases[0]] },
      { projectKey: "ZZ" }, { extra: true }]) {
      expect(() => grade({ ...suite, ...bad }, report)).toThrow();
    }
    for (const bad of [{ version: "old" }, { revision: " " }, { extra: true },
      { observations: [observation, observation] },
      { observations: [{ key: "SUP-9999", actual: "" }] },
      { observations: [{ ...observation, extra: "data" }] },
      { observations: [{ key, actual: "x".repeat(1027) }] }]) {
      expect(() => grade(suite, { ...report, ...bad })).toThrow();
    }
    for (const actual of [null, 731, {}, [], new String("000731")]) {
      expect(() => grade(suite, { ...report, observations: [{ key, actual: actual as string }] })).toThrow();
    }
  });

  it("canonicalizes order and includes case content", () => {
    const reordered = [...suite.cases].reverse().map(({ expected, ...rest }) => ({ expected, ...rest }));
    expect(versionOf(reordered)).toBe(suite.version);
    reordered[0].rule += " 雪";
    expect(versionOf(reordered)).not.toBe(suite.version);
  });

  it("copies only exact fields and preserves literal Unicode and quotes", () => {
    const data = { ...body, title: '雪 "{x}" <script>throw 1</script>' };
    expect(parseCase(key, JSON.stringify(data))).toEqual({ key, ...data });
    expect(validateCase({ key, ...data }).input).not.toBe(data.input);
    for (const bad of [{ key }, { title: " " }, { title: "a".repeat(2000) }, { rule: 1 },
      { expected: null }, { input: { kind: "code", value: "" } },
      { input: { ...body.input, script: "" } }, { input: { ...body.input, value: 1 } }]) {
      expect(() => parseCase(key, JSON.stringify({ ...body, ...bad }))).toThrow();
    }
    const duplicate = JSON.stringify(body).replace('"kind"', '"k\\u0069nd":"text","kind"');
    expect(() => parseCase(key, duplicate)).toThrow(/Duplicate/);
    expect(() => parseCase(key, "private-data")).toThrow(/^Invalid JSON$/);
    expect(() => validateCase({ ...body, key: "__proto__" })).toThrow();
  });
});
