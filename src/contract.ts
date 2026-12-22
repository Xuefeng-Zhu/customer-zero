// Pure JSON shared by Jira, Forge actions and the customer-side test runner.
export type Input = { kind: "id" | "text" | "date" | "empty"; value: string };
export type Case = { key: string; title: string; rule: string; input: Input; expected: string };
export type Suite = { projectKey: string; version: string; cases: Case[] };
export type Observation = { key: string; actual: string };
export type Report = { version: string; revision: string; observations: Observation[] };
export type Result = Case & { actual: string | null; status: "pass" | "fail" | "untested" };
export type Verdict = { revision: string; version: string; rows: Result[]; passed: number; failed: number; untested: number; status: "blocked" | "incomplete" | "passed" };
export type Snapshot = { suite: Suite; latest: Verdict | null };
