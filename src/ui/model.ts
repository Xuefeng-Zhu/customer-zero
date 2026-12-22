import type { Report, Suite, Verdict, Snapshot } from "../contract";
import { grade, parseData } from "../core";

export function unreported(suite: Suite): Verdict {
  return {
    version: suite.version, revision: "", status: "incomplete",
    passed: 0, failed: 0, untested: suite.cases.length,
    rows: suite.cases.map(c => ({ ...c, actual: null, status: "untested" })),
  };
}

export function preview(suite: Suite, json: string) {
  let report: Report;
  try {
    report = parseData(json) as Report;
  } catch {
    throw new Error("Check the JSON syntax, size and duplicate fields.");
  }
  if (!report || typeof report.revision !== "string" || !report.revision.trim()
      || !Array.isArray(report.observations)) {
    throw new Error("Include a revision, version and observations array.");
  }
  if (report.version !== suite.version) {
    throw new Error("The suite version differs. Refresh Jira and run the current cases.");
  }
  const remaining = new Set(suite.cases.map(c => c.key));
  for (const item of report.observations) {
    if (!item || typeof item.actual !== "string" || !remaining.delete(item.key)) {
      throw new Error("Each observation needs a unique case key from this suite and a string actual value.");
    }
  }
  return grade(suite, report);
}

export function checkSnapshot(snapshot: Snapshot, project: string) {
  const { suite, latest } = snapshot;
  if (suite.projectKey !== project || !Array.isArray(suite.cases)
      || (latest && latest.version !== suite.version)) {
    throw new Error("Invalid snapshot");
  }
  return snapshot;
}

// Keep common context visible, including quotes and escaped whitespace.
export function difference(expected: string, actual: string) {
  const left = Array.from(JSON.stringify(expected));
  const right = Array.from(JSON.stringify(actual));
  let start = 0, end = 0;
  while (start < left.length && left[start] === right[start]) start++;
  while (end < Math.min(left.length, right.length) - start
    && left[left.length - end - 1] === right[right.length - end - 1]) end++;
  return [left, right].map(chars => [
    chars.slice(0, start).join(""),
    chars.slice(start, chars.length - end).join(""),
    chars.slice(chars.length - end).join(""),
  ]);
}
