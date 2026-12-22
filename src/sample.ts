import type { Case, Report, Suite } from "./contract";
import { validateSuite, versionOf } from "./core";
import { before, after } from "../client/csv";

const cases: Case[] = [
  {
    key: "SUP-1842", title: "Customer IDs lose leading zeros on export",
    rule: "Keep every digit of the customer ID, including leading zeros.",
    input: { kind: "id", value: "000731" }, expected: "000731",
  },
  {
    key: "SUP-2103", title: "Japanese customer names must survive CSV export",
    rule: "Preserve Japanese characters and the full-width space.",
    input: { kind: "text", value: "田中　花子" }, expected: "田中　花子",
  },
  {
    key: "SUP-3291", title: "Tokyo orders appear under the previous day",
    rule: "Export YYYY-MM-DD in the timestamp’s original offset.",
    input: { kind: "date", value: "2026-04-01T00:30:00+09:00" }, expected: "2026-04-01",
  },
  {
    key: "SUP-3370", title: "Missing apartment numbers must leave a blank cell",
    rule: "Write an empty field with no placeholder or quotes.",
    input: { kind: "empty", value: "" }, expected: "",
  },
  {
    key: "SUP-3426", title: "A comma in the company name shifts subsequent columns",
    rule: "Enclose comma-containing text in quotes and double embedded quotes.",
    input: { kind: "text", value: 'North, "West" Ltd' }, expected: '"North, ""West"" Ltd"',
  },
  {
    key: "SUP-3580", title: "Long account IDs must retain their final digits",
    rule: "Preserve all digits even beyond the safe integer range.",
    input: { kind: "id", value: "9007199254740993123" }, expected: "9007199254740993123",
  },
];

export const sampleSuite: Suite = { projectKey: "SUP", version: versionOf(cases), cases };

export function runSample(mode: "before" | "after", suite: Suite = sampleSuite): Report {
  const { version, cases } = validateSuite(suite);
  const serialize = mode === "before" ? before : after;
  return { version, revision: mode,
    observations: cases.map(({ key, input }) => ({ key, actual: serialize(input) })) };
}
