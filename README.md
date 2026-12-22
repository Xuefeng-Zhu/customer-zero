# Customer Zero

Turn a resolved Jira issue into a regression test that a developer or coding agent can rerun before merging a change.

A CSV refactor turned `00009021` into `9021` and moved a late-night order into the next day. In the demo, Codex retrieves two synthetic cases from a real Jira development project through Atlassian MCP, reproduces both failures and fixes the exporter. With approval, it sends one report to Forge and reads back **2/2 passed**.

[Watch the 100-second demo](https://youtu.be/gkQ1S3CjQi4) · [Jump to the MCP run](https://youtu.be/gkQ1S3CjQi4?t=30) · [Install from the Devpost page](https://devpost.com/software/customer-zero) · [Testing guide](docs/judges.md)

## Try it in Jira

1. On [Devpost](https://devpost.com/software/customer-zero), find **Try it in Jira** in the project story. A Jira Cloud site admin can follow **Install Customer Zero in Jira Cloud** and select **Get app**. Review the Jira read and app storage permissions.
2. In a software project, select **Customer Zero** in the project navigation or under **More**. The **Sample** badge means you are using the six built-in examples. You can run these without MCP or your own issues.
3. Select **Before · Refactor** and inspect **Failures**. The ID loses three zeros. The Tokyo order at 00:30 on April 1 shifts to March 31 in UTC. Choose **After · Fix** to see **4/6** become **6/6**. **Export evidence JSON** includes both runs.

![Before and after results for the six built-in Jira cases](assets/jira-sample.jpg)

The video uses two separate Jira cases. Its December 22 order at 23:50 in UTC−08:00 shifts forward a day. The rule is the same in both examples. Preserve the date at the original offset.

## Reproduce the demo locally

With Node.js 24, run these commands from the repository root. The runner needs no npm install, Atlassian credentials or network access. Use fresh output paths.

```sh
node client/run.mts --suite evidence/suite.json --sample before --out before.json
node client/run.mts --suite evidence/suite.json --sample after --out after.json
npm run test:runner
```

The first two commands write observations. Compare them with the [recorded baseline](evidence/before.json) and [fixed report](evidence/after.json). The last command checks the two recorded MOBL examples and exits successfully when both expected outcomes are reproduced.

| Synthetic case | Refactor | Fix |
| --- | --- | --- |
| MOBL-61 · customer identifier | `9021` | `00009021` |
| MOBL-62 · local date | `2026-12-23` | `2026-12-22` |

For a browser-only trial, download [the standalone HTML file](https://raw.githubusercontent.com/Xuefeng-Zhu/customer-zero/main/preview/Customer-Zero.html) and open the saved file locally. It runs the six-case sample. Live Jira access requires the installed app.

## Test your own change

1. Create a [reviewed case](docs/jira.md) using **one JSON code block as the entire description** of a dedicated Jira issue. Keep the original support conversation intact. Use synthetic or redacted data, add `cz-case` and move the issue to a Done-category status. The project must contain 1–30 visible, valid cases. A malformed labeled issue blocks the whole suite.
2. Choose **Load live cases** and **Download suite JSON**. Confirm the project badge. Save the file as `suite.json`. Get the [runner kit](preview/Customer-Zero-runner.zip) via **Setup → Download runner ZIP** or use this checkout.
3. Run a sample command below or implement the [local adapter](client/README.md). It receives each input without its expected value. Only execute code you trust.

```sh
node client/run.mts --suite suite.json --sample before --out my-before.json
node client/run.mts --suite suite.json --sample after --out my-after.json
```

Use `client/run.mts` for custom suites. The optional file argument to `npm run test:runner` only checks an exact copy of the original MOBL fixture.

In live mode, select **Import report → Preview report**. Review the observations. **Cancel** discards the preview. **Save report to Forge** replaces your latest report for this exact suite. **Refresh** reads it back. The app leaves Jira issues unchanged.

## Atlassian MCP

The Forge app uses the `rovo:mcp` module. The [setup instructions](docs/judges.md#4-optional-atlassian-mcp-check) cover admin enablement, the endpoint, OAuth and cleanup. Discover names in the installed environment. Development tool names have a `_development` suffix.

| Tool | Purpose |
| --- | --- |
| `find_customer_regressions` | List visible case keys and reviewed titles |
| `get_reproduction_case` | Inspect one input and its rule |
| `get_customer_contracts` | Fetch a versioned suite for local testing |
| `report_test_results` | Save reviewed observations after approval |
| `get_change_verdict` | Reload visible cases and regrade the matching report |

[Agent instructions](skills/customer-zero/SKILL.md) · [Tool inputs](docs/jira.md) · [MCP test evidence](evidence/mcp.md) · [Saved Codex verdict](evidence/codex-verdict.json)

The Jira page uses Forge Custom UI, React and Atlaskit. Forge searches Jira as the caller and compares exact strings. Missing observations remain untested. A stale report is rejected. A pass cannot prove which code ran or enforce a merge policy. Forge storage keeps a report per user, project and suite. Older versions may remain stored. See the [privacy policy](docs/Customer-Zero-Privacy.md).

## Development

Use Node.js **24.24.0** as pinned in `.nvmrc`. Earlier Node 24 releases may run the sample but fail to start the bundled Forge CLI. The browser test requires local Google Chrome.

```sh
npm ci
npm run check
npm run preview:offline
npm run test:browser
npm ci --prefix scripts/mcp --ignore-scripts
npm test --prefix scripts/mcp
```

The SDK tests run in memory. See [development acceptance](evidence/README.md) for the scope of the live and offline checks. To rebuild the runner after editing its files, use `npm run pack:runner` with zip and unzip installed, then rebuild the UI and offline preview.

To deploy a separate app, copy `manifest.template.yml` to `manifest.yml` in a fresh checkout and use Forge CLI to register your own app. Build the UI, run `npm run forge -- lint`, then deploy and install on a development site. The scopes are `read:jira-work` and `storage:app`. Use your own app ID for its MCP endpoint. Keep credentials outside this repository.
