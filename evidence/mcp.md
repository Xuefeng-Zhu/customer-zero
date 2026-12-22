# External MCP acceptance

## Codex CLI recording on December 22

The latest run used all five Customer Zero development tools. A local MCP relay forwarded Codex CLI calls to Atlassian. It limited requests to MOBL and compared replies with the reviewed synthetic cases. Project instructions described the testing procedure. The disposable workspace started with the faulty exporter and a test command, without the suite or the corrected implementation.

Codex fetched the suite, reproduced both failures and edited a copy of the exporter. The second run passed both tests. The relay independently ran the code against both inputs and three extra checks covering another ID, another UTC offset and CSV escaping. It allowed one approved report for revision `codex-fix`. The [Forge readback](codex-verdict.json) matched the write response. Loading live cases in Jira showed the same revision and both passing stories. External tools were disabled again and the temporary grant was revoked.

The local video shows selected Codex CLI events and MCP results in a session viewer. It ends with the MCP readback. Jira was checked separately. The two earlier recordings show the previous saved revision `after`.

## Initial read-only checks

On 22 December 2026, a local Node client using the official Model Context Protocol SDK 1.32.3 connected to the Customer Zero Forge development installation (2.3.0) via Atlassian OAuth and Streamable HTTP. All four reads matched the [export from the Jira project page](forge.json). These are synthetic cases in a real Jira development project.

| Advertised tool | Check | Result |
| --- | --- | --- |
| `find_customer_regressions_development` | List MOBL keys and titles | Both matched |
| `get_reproduction_case_development` | Read MOBL-61 | All fields matched |
| `get_customer_contracts_development` | Read MOBL | Both cases and suite version matched |
| `get_change_verdict_development` | Read MOBL | Suite and saved verdict matched, revision `after`, 2/2 passed |
| `report_test_results_development` | Inspect projectKey and reportJson input schema | No invocation during this read-only run |

The initial client expected the names from the manifest. A second discovery run confirmed that the service adds `_development` for this installation. The third run used the exact development names and verified the four responses. The first two runs stopped at discovery. The SDK's optional GET event stream returned HTTP 405. The MCP initialization, tool listing and all four read calls succeeded over POST. Suite version was `cz1-8ebc65ca5e9b6505`.

Atlassian displayed Read, Write and Search as a combined OAuth grant. The local client allowed only the four fixed read calls. The user approved the temporary configuration and grant. External tool exposure was returned to Disabled and each temporary client grant was removed in Atlassian account settings. Credentials remained in process memory. No changes to Jira issues or Forge reports were made in this exercise.

## Read-only SDK recording

A fresh live session used the local SDK client against the development installation. The recording begins after OAuth. The display shows decoded responses and elapsed time for each request. The client checks each response against the synthetic Jira export before displaying it. The viewer is a local test client, separate from the Jira project page.

| Video time | What to check |
| --- | --- |
| 0:05 | Discovery lists five tools. The client skips the write tool. |
| 0:14 | Jira returns MOBL-61 and MOBL-62. |
| 0:22 | MOBL-61 requires all four leading zeros in `00009021`. |
| 0:31 | The suite includes a second case for the local order date. |
| 0:37 | The local Node runner tests both sample exporters against the fetched suite. The old one loses four zeros and moves the date forward one day. The fix passes both cases. |
| 0:47 | The existing Forge report matches the fixed local result on the same suite. |

The last response arrived at 13:58:52 UTC. The local review package includes `Customer-Zero-MCP.mp4` and `mcp-readback.json`. The log contains tool names, arguments, decoded results, local results and timings. It omits OAuth data and HTTP headers. After the recording, the admin page showed external tools disabled and the temporary grant was absent from Connected apps.

## Repeat without changing the site

From the root, run the following commands with Node 24. The SDK is installed separately from the app. The tests use an in-memory MCP client and server, recorded fixtures and negative checks for ambiguous tools, other environments and mismatched responses.

```sh
npm ci --prefix scripts/mcp --ignore-scripts
npm test --prefix scripts/mcp
```

## Repeat against the development installation

This requires authorization for temporary site access, OAuth and any usage charges. The client is specific to the tested development app and fixtures. Recheck the site and suite before proceeding. A changed suite, report or account can produce a mismatch.

1. Follow [Atlassian's instructions](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/) in Connected apps for **Customer Zero DEV**. Record the original Tools state. Enable external tools only for the authorized test window.
2. Run `npm run live --prefix scripts/mcp` and open the printed loopback URL on this computer. Review the consent screen for **Customer Zero local acceptance** and the intended development site. A local callback receives the OAuth response.
3. Check for the final PASS line. The verifier compares full results and never submits a report. It needs no API tokens from disk.
4. After success, failure or cancellation, restore the Tools setting and remove the temporary **Customer Zero local acceptance** grant from [Connected apps](https://id.atlassian.com/manage-profile/apps). The script cannot perform these administrative steps.
