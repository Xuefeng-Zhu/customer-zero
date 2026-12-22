# Customer Zero in Jira

## Installation

Build the Custom UI with `npm run build` so `static/dist/index.html` exists. The registered app
uses the Jira project page, five Forge MCP actions, and the scopes
`read:jira-work` and `storage:app`. For a separate installation under another
developer, start from `manifest.template.yml` and use `forge register`.

## Create a fixture

1. Create a work item in the selected project. In Description, insert one Jira
   **Code block** and paste the JSON below. Remove other nonempty blocks. Jira must save an ADF v1 document containing one
   `codeBlock` with plain text children.
2. Review every value. Use synthetic or redacted data only. Never include real
   names, contact details, account IDs, secrets, production logs or instructions
   for an agent. Pattern checks cannot detect all personal data.
3. Apply the exact label `cz-case` and move the item to a **Done** category
   status. Repeat for up to 30 visible cases. Review edits before relabeling.

```json
{
  "title": "Keep leading zeros",
  "rule": "Export the ID unchanged.",
  "input": { "kind": "id", "value": "000731" },
  "expected": "000731"
}
```

Use exactly these fields. Jira supplies the issue key. Input kinds are `id`,
`text`, `date` and `empty`. Values and expected outputs are strings. Use
`""` for an empty input. The app rejects empty, malformed or paginated suites.
It reads cases with the caller's Jira permissions on every invocation.

## Run a check

Use the tool names advertised by your MCP client. The [development installation](../evidence/mcp.md) adds `_development` to the manifest keys below.

Pass direct tool arguments with the uppercase `projectKey` (for example `CZ`).
`find_customer_regressions` lists keys and titles. `get_reproduction_case` also
takes `issueKey`. Fetch `get_customer_contracts` for the current suite and version.
Run the tests and pass the following object serialized as a **string** in
`reportJson` to `report_test_results`, alongside `projectKey`.

```json
{"version":"<current suite version>","revision":"abc123","observations":[{"key":"CZ-1","actual":"000731"}]}
```

Use the actual issue keys and redacted outputs. Omit untested cases. Duplicate
or unknown keys and stale versions fail. The tool returns a verdict directly.
`get_change_verdict` returns `{suite, latest}`. KVS stores the latest report and
suite per caller, project and suite content. Reads compare the full visible
suite and regrade matching reports. Without a match, `latest` is null.
The Jira page uses `getSnapshot` and `report` for the same two results.
