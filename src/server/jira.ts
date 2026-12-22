import api, { route } from "@forge/api";
import type { Case, Suite } from "../contract";
import { parseCase, versionOf } from "../core";

const limit = 30;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Only fixed instructions and validated issue keys may reach the project page.
export class CaseError extends Error {}

function plain(node: Record<string, unknown>) {
  return (node.marks === undefined || (Array.isArray(node.marks) && !node.marks.length));
}

function emptyParagraph(node: unknown) {
  return object(node) && node.type === "paragraph" && plain(node) &&
    (node.content === undefined || (Array.isArray(node.content) && node.content.every(child =>
      object(child) && child.type === "text" && plain(child) && typeof child.text === "string" && !child.text.trim())));
}

// ADF editor metadata can change. Only read plain text from one code block.
function caseJson(doc: unknown, key: string): string {
  if (!object(doc) || doc.type !== "doc" || doc.version !== 1 || !Array.isArray(doc.content))
    throw new CaseError(key + " needs a Jira description with one code block.");
  const blocks = doc.content.filter(node => !emptyParagraph(node));
  const block = blocks[0];
  if (blocks.length !== 1 || !object(block) || block.type !== "codeBlock" || !plain(block) ||
      !Array.isArray(block.content) || !block.content.length)
    throw new CaseError(key + " needs exactly one code block with no other content.");
  return block.content.map(node => {
    if (!object(node) || node.type !== "text" || typeof node.text !== "string" ||
        !plain(node) || node.content !== undefined)
      throw new CaseError(key + " needs plain text inside the code block.");
    return node.text;
  }).join("").trim();
}

// Defense in depth only. The label is a human review gate for synthetic/redacted data.
export function checkRedacted(...values: string[]) {
  for (const value of values) {
    if (/@|account[_ -]?id\s*[:=]|ari:cloud:|\b[a-f0-9]{24}\b|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|\b\d{3}-\d{2}-\d{4}\b|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/i.test(value.normalize("NFKC"))) {
      throw new Error("Use only redacted or synthetic data.");
    }
  }
}

function readCase(issue: unknown, project: string): Case {
  if (!object(issue) || typeof issue.key !== "string" || !issue.key.startsWith(project + "-") ||
      !/^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(issue.key) || !object(issue.fields))
    throw new CaseError("Jira returned an unexpected issue. Check project access.");
  const { project: source, status, labels, description } = issue.fields;
  if (!object(source) || source.key !== project ||
      !object(status) || !object(status.statusCategory) || status.statusCategory.key !== "done" ||
      !Array.isArray(labels) || !labels.every(v => typeof v === "string") ||
      !labels.includes("cz-case"))
    throw new CaseError(issue.key + " must be Done with the cz-case label in this project.");
  const json = caseJson(description, issue.key);
  let item: Case;
  try {
    item = parseCase(issue.key, json);
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid JSON")
      throw new CaseError(issue.key + " contains invalid JSON. Check quotes and punctuation.");
    throw new CaseError(issue.key + " has invalid case fields. See Setup for the required JSON format.");
  }
  try {
    checkRedacted(item.title, item.rule, item.input.value, item.expected);
  } catch {
    throw new CaseError(issue.key + " requires redacted or synthetic values.");
  }
  return item;
}

export async function visibleSuite(projectKey: string): Promise<Suite> {
  if (typeof projectKey !== "string" || !/^[A-Z][A-Z0-9_]{0,63}$/.test(projectKey)) {
    throw new Error("Invalid Jira project key.");
  }
  let page: unknown;
  try {
    const response = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        jql: `project = "${projectKey}" AND statusCategory = Done AND labels = "cz-case" ORDER BY key ASC`,
        fields: ["description", "project", "status", "labels"],
        maxResults: limit,
      }),
    });
    if (!response.ok) throw new Error();
    page = await response.json();
  } catch {
    throw new Error("Jira search failed. Check access and try again.");
  }
  if (!object(page) || !Array.isArray(page.issues) || page.isLast !== true ||
      page.nextPageToken != null || page.issues.length > limit ||
      (page.total !== undefined && page.total !== page.issues.length) ||
      (page.startAt !== undefined && page.startAt !== 0) ||
      [page.warningMessages, page.errorMessages].some(v => v !== undefined && (!Array.isArray(v) || v.length)) ||
      page.errors !== undefined) {
    throw new Error("Incomplete Jira search. A single complete page of up to 30 cases is required.");
  }
  if (!page.issues.length) throw new Error("No visible Done cz-case issues in this project.");
  const cases = page.issues.map(issue => readCase(issue, projectKey))
    .sort((a, b) => a.key.localeCompare(b.key, "en"));
  return { projectKey, version: versionOf(cases), cases };
}
