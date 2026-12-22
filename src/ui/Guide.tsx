import runnerUrl from "../../preview/Customer-Zero-runner.zip?url";
import DownloadIcon from "@atlaskit/icon/core/download";
import Button from "@atlaskit/button/new";
import Heading from "@atlaskit/heading";
import CrossIcon from "@atlaskit/icon/core/cross";
import type { Suite } from "../contract";
import { sampleSuite } from "../sample";

export function Guide({ suite, close }: { suite: Suite; close: () => void }) {
  const { title, rule, input, expected } = sampleSuite.cases[0];
  return <section className="panel guide" aria-label="Setup guide">
    <div className="spread"><Heading as="h2" size="medium">Set up Customer Zero</Heading>
      <Button appearance="subtle" iconBefore={CrossIcon} onClick={close}>Close</Button></div>
    <div className="columns">
      <div>
        <Heading as="h3" size="small">1. Jira cases</Heading>
        <p>Use synthetic or redacted data only. Resolve a ticket in the Done category and label it <code>cz-case</code>. Its entire description must be one code block containing JSON like this.</p>
        <pre>{JSON.stringify({ title, rule, input, expected }, null, 2)}</pre>
        <p>In the installed Jira project page, load or refresh live cases. Your visible suite must contain 1–30 cases.</p>
      </div>
      <div>
        <Heading as="h3" size="small">2. Run outside Jira</Heading>
        <p>Unzip the Node 24 runner. It includes the test guide, sample code and an agent skill. No npm install is needed.</p>
        <div className="runnerDownload"><Button iconBefore={DownloadIcon} onClick={() => {
          const link = document.createElement("a");
          link.href = runnerUrl;
          link.download = "Customer-Zero-runner.zip";
          link.click();
        }}>Download runner ZIP</Button></div>
        <p>Choose <strong>Download suite JSON</strong> below. Save <code>suite.json</code> beside the extracted <code>client</code> folder. Run both CSV examples from that directory.</p>
        <pre>node client/run.mts --suite suite.json --sample before --out before.json</pre>
        <pre>node client/run.mts --suite suite.json --sample after --out after.json</pre>
        <p>For your own software, use a trusted adapter that exports <code>serialize(input)</code> and returns a string.</p>
        <pre>node client/run.mts --suite suite.json --adapter ./adapter.mjs --revision my-commit --out report.json</pre>
        <p>Import the redacted report in live mode. Omit untested cases. Preview before saving. Forge stores your latest report without editing Jira issues.</p>
        <Heading as="h3" size="small">3. MCP alternative</Heading>
        <p>Discover the tool names for this installation. On development, append <code>_development</code> to each name. Call <code>get_customer_contracts</code> with <code>projectKey</code> ({suite.projectKey}). Run the suite locally. With approval, send the project key and the report as a <code>reportJson</code> string to <code>report_test_results</code>. Read <code>get_change_verdict</code> or refresh Jira.</p>
      </div>
    </div>
  </section>;
}
