# Customer Zero development acceptance

Tested on 22 December 2026. The two writes and export used Forge development 2.2.0. After a button label and spacing update, a full page reload and live read on development 2.3.0 returned the saved after revision with 2/2 passing. The Jira project was Mobile Dev. Both stories are synthetic and remain in Done for repeat testing. No production customer records were used.

## Results from the installed Jira project page

1. Loaded two visible `cz-case` stories. The initial result showed two untested cases. [suite.json](suite.json) is the actual download, version `cz1-8ebc65ca5e9b6505`.
2. Ran both sample CSV serializers in Node. The [before](before.json) and [after](after.json) reports match the observations previewed on the page. A deliberately stale version was rejected in preview.
3. Saved the baseline to Forge and refreshed. Both cases failed. Saved the corrected report for the same user, exported [the comparison](forge.json) and refreshed again. Both cases passed. The latest stored revision was `after`. Saving a report does not update the Jira stories.

| Issue | Behavior | Before | After and expected |
| --- | --- | --- | --- |
| MOBL-61 | Keep leading zeros | `9021` | `00009021` |
| MOBL-62 | Preserve the local day at UTC−08:00 | `2026-12-23` | `2026-12-22` |

The local CLI exercises two implementations in `client/csv.ts`. The server independently grades the submitted values. Neither the suite version nor a verdict authenticates the code or proves that a particular revision ran.

## Reproduce offline

From the repository root, run these commands with Node 24 and local Chrome installed.

```sh
npm ci
npm run check
npm run test:runner -- evidence/suite.json
npm run preview:offline
npm run test:browser
```

- 53 tests passed, including a check that runs all five action handlers with the downloaded cases, executes the CLI and compares both verdicts with the exported result. That check uses mocked Jira and KVS services.
- The offline UI passed at 1260, 850 and 390 CSS pixels. On the separate six-case sample, the baseline passed four, a manual edit passed five, rerunning reset to four, and the fix passed all six.
- TypeScript, Vite and Forge lint passed. Vite flagged bundle size (623 kB minified, 186 kB gzip) and shared theme imports.
- The Jira project page used real Forge resolvers and storage. [External MCP acceptance](mcp.md) subsequently verified OAuth, discovery of five tools and all four read operations on development 2.3.0. A later Codex CLI run used all five tools and replaced the previous report with [codex-fix](codex-verdict.json). Both cases passed. External access is off again.
