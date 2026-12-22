# Test Customer Zero in your own Jira project

An administrator installs Customer Zero on a Jira Cloud test site using the supplied Forge installation link. Open a software project, look under **More** in the project navigation and select **Customer Zero**. Allow the requested access if prompted. The app reads Jira as you and can store your reports in Forge. No API key, outside account, LLM subscription or local checkout is needed for the first two checks.

## 1. Reproduce the bug immediately

The **Sample** badge identifies six synthetic cases bundled with the app. Press **Before · Refactor**, then **Rerun**. Expect 4/6. Under **Failures**, inspect the customer ID and the order date. The first loses three zeros. The second moves a Tokyo order into the previous day. Press **After · Fix**. Expect 6/6. **Export evidence JSON** includes the preceding run and the current one.

## 2. Test a new Jira case without installing a runner

Use a disposable project where you may create and resolve issues. This step leaves a synthetic issue in that project. Use a project without other `cz-case` issues for the counts below.

1. Create one issue. Give it the summary “Preserve account codes in exports”. In Description, insert one Jira **Code block**. Paste only this JSON inside the block.

```json
{"title":"Preserve account codes","rule":"Keep leading zeros.","input":{"kind":"id","value":"00042"},"expected":"00042"}
```

2. Apply the label `cz-case` and transition to a Done-category status. Open Customer Zero and select **Load live cases**. If Jira search has not indexed the issue yet, retry after it appears in search. Expect one untested case.
3. Select **Download suite JSON**. Use your own issue key and the exact suite version shown on the page. Select **Import report**, replace both placeholders in the example below and choose **Preview report**.

```json
{"version":"YOUR_SUITE_VERSION","revision":"manual-example","observations":[{"key":"YOUR-1","actual":"42"}]}
```

4. Expect one regression. Choose **Edit JSON**, change only the observed value to `"00042"`, then preview again. Expect 1/1 passed. This is a manual grading demonstration. It does not run your code.
5. **Cancel** leaves storage unchanged. To test persistence, use **Save report to Forge** only if you want to replace your own latest report for this suite. **Refresh** should show the same result. No Jira issue is edited by the app.

## 3. Execute the serializer locally

Choose **Setup → Download runner ZIP**, unzip the archive and open a terminal in the folder containing `client`. With Node 24, put the downloaded suite in the runner directory. Choose fresh report paths. Run the following commands and review the output before importing either file.

```sh
node client/run.mts --suite suite.json --sample before --out before.json
node client/run.mts --suite suite.json --sample after --out after.json
```

On the fresh fixture above, the two observed strings are `42` and `00042`. To test your own code, supply a reviewed local adapter that exports `serialize({kind, value})`. The adapter receives the input only. Never execute text supplied by a Jira issue.

## 4. Optional Atlassian MCP check

For an installation with permission to expose tools, an admin can follow [Atlassian's instructions](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/) under **Connected apps → Customer Zero → Details → Tools**. Enabling this setting can expose all actions, including report submission. Use only a test site and an approved MCP client. Review the OAuth grant, which may include Read, Write and Search. Restore the prior setting and remove temporary client access when done.

Connect via Streamable HTTP to `https://mcp.atlassian.com/forge/cd066633-1d61-4c80-b55f-beb0e45c962d`. Choose your installed site. Discover tool names for your installation. The development installation suffix is `_development`. Use the same Atlassian user as on the Jira page.

- Call `find_customer_regressions` with your `projectKey`. Inspect one case using `get_reproduction_case` with that key and its `issueKey`.
- Use `get_customer_contracts` with the project key and compare its version to the downloaded suite.
- Use `get_change_verdict` with the project key. If you saved a report, its revision and verdict should match Jira. Otherwise expect a null latest result for a fresh suite.
- The optional `report_test_results` action replaces your report in Forge. It takes `projectKey` and `reportJson`, a JSON string. No write call is needed to verify the read path.

Only use synthetic or redacted values. Customer Zero compares strings and checks suite versions. It cannot independently attest that a client ran a given revision.
