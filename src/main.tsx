import "@atlaskit/css-reset";
import Button from "@atlaskit/button/new";
import Heading from "@atlaskit/heading";
import Lozenge from "@atlaskit/lozenge";
import SectionMessage from "@atlaskit/section-message";
import TextArea from "@atlaskit/textarea";
import BookIcon from "@atlaskit/icon/core/book-with-bookmark";
import CrossIcon from "@atlaskit/icon/core/cross";
import FlaskIcon from "@atlaskit/icon/core/flask";
import RefreshIcon from "@atlaskit/icon/core/refresh";
import RetryIcon from "@atlaskit/icon/core/retry";
import UploadIcon from "@atlaskit/icon/core/upload";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { Snapshot, Verdict } from "./contract";
import { sampleSuite, runSample } from "./sample";
import { grade } from "./core";
import { Workbench } from "./ui/Workbench";
import { ConnectionError, enableTheme, fetchCases, openIssue, saveReport } from "./ui/forge";
import { preview, unreported } from "./ui/model";
import { Guide } from "./ui/Guide";
import "./dashboard.css";

type Mode = "before" | "after";
function sample(mode: Mode) {
  const report = runSample(mode, sampleSuite);
  return { mode, report, verdict: grade(sampleSuite, report) };
}

function App() {
  const [local, setLocal] = useState(() => sample("before"));
  const [live, setLive] = useState<Snapshot>();
  const [previous, setPrevious] = useState<Verdict>();
  const [help, setHelp] = useState(false);
  const [json, setJson] = useState<string>();
  const [draft, setDraft] = useState<Verdict>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const suite = live?.suite ?? sampleSuite;
  const verdict = live ? draft ?? live.latest ?? unreported(suite) : local.verdict;
  const source = !live ? "CSV export (synthetic cases)" : draft ? "Unsaved preview" : live.latest ? "Latest report in Forge" : "No report yet";

  function clear() {
    setJson(undefined);
    setDraft(undefined);
    setError("");
    setNotice("");
  }

  function run(mode: Mode) {
    clear();
    setPrevious(local.verdict);
    setLocal(sample(mode));
    setNotice("Ran " + (mode === "before" ? "the refactor" : "the fix") + " locally.");
  }

  function edit(key: string, actual: string) {
    const report = { ...local.report, revision: local.mode + " + sandbox",
      observations: local.report.observations.map(o => o.key === key ? { key, actual } : o) };
    setPrevious(local.verdict);
    setLocal({ ...local, report, verdict: grade(sampleSuite, report) });
    setNotice("Regraded " + key + " locally. Rerun to discard sandbox changes.");
  }

  async function load() {
    if (busy) return;
    clear();
    setBusy("Loading Jira cases…");
    try {
      setLive(await fetchCases(live?.suite.projectKey));
      setPrevious(undefined);
    } catch (e) {
      setLive(undefined);
      if (live) setPrevious(undefined);
      setError(e instanceof ConnectionError ? e.message :
        "Couldn’t load Jira cases. Check project access and resolved cz-case tickets, then try again. Showing the sample.");
    } finally { setBusy(""); }
  }

  function inspect() {
    if (!live || !json) return;
    setError("");
    try { setDraft(preview(suite, json)); }
    catch (e) {
      setError(e instanceof Error && e.message.endsWith(".") ? e.message :
        "Check the report fields and lengths. Use only version, revision and observations with key and actual.");
    }
  }

  async function save() {
    if (!live || !draft || !json || busy) return;
    setBusy("Checking Jira and saving…");
    setError("");
    try {
      const fresh = await fetchCases(suite.projectKey).catch(() => undefined);
      if (!fresh) {
        clear();
        setLive(undefined);
        setPrevious(undefined);
        setError("Couldn’t confirm access to the current Jira suite. Nothing was submitted. Showing the sample.");
        return;
      }
      if (fresh.suite.version !== suite.version || JSON.stringify(fresh.latest) !== JSON.stringify(live.latest)) {
        setLive(fresh);
        setPrevious(undefined);
        setDraft(undefined);
        setError("Jira changed since the preview. Review the latest cases and preview again before saving.");
        return;
      }
      const latest = await saveReport(suite.projectKey, suite.version, json);
      setPrevious(live.latest ?? undefined);
      setLive({ suite, latest });
      clear();
      setNotice("Latest report saved in Forge. Jira issues were left unchanged.");
    } catch {
      setDraft(undefined);
      setError("Save couldn’t be confirmed. Check project access and use only redacted values. Refresh Jira before retrying.");
    } finally { setBusy(""); }
  }

  return <main aria-busy={!!busy}>
    <header className="spread">
      <div className="intro">
        <div className="actions">
          <Heading as="h1" size="large">Customer Zero</Heading>
          <Lozenge appearance={live ? "success" : "inprogress"}>{live ? "Jira · " + suite.projectKey : "Sample"}</Lozenge>
        </div>
        <p>Replay resolved Jira cases against a code change.</p>
      </div>
      <div className="actions" role="group" aria-label="Project actions">
        <Button appearance="subtle" aria-expanded={help} iconBefore={BookIcon} onClick={() => setHelp(!help)}>Setup</Button>
        {live && <Button isDisabled={!!busy} iconBefore={FlaskIcon}
          onClick={() => { clear(); setLive(undefined); setPrevious(undefined); }}>Sample</Button>}
        <Button isDisabled={!!busy} iconBefore={live ? RefreshIcon : undefined} onClick={load}>
          {live ? "Refresh" : "Load live cases"}
        </Button>
      </div>
    </header>
    {help && <Guide suite={suite} close={() => setHelp(false)} />}
    <div role="status">{(busy || notice) && <p className={!busy && !live ? "srOnly" : "message"}>{busy || notice}</p>}</div>
    {live && <p className="disclaimer">Results are caller-reported. Customer Zero compares values and cannot verify that the code ran.</p>}
    {live && json !== undefined && <section className="importer">
      <div className="spread"><strong>{draft ? "Preview only · Review results below" : "Import report JSON"}</strong>
        <Button appearance="subtle" iconBefore={CrossIcon} isDisabled={!!busy} onClick={clear}>Cancel</Button></div>
      {draft ? <div className="actions">
        <span>Saving replaces your latest report for {suite.projectKey} in Forge. No Jira issues are edited.</span>
        <Button isDisabled={!!busy} onClick={() => setDraft(undefined)}>Edit JSON</Button>
        <Button appearance="primary" isDisabled={!!busy} onClick={save}>Save report to Forge</Button>
      </div> : <>
        <TextArea aria-label="Report JSON" isDisabled={!!busy} isMonospaced spellCheck={false} minimumRows={5} resize="vertical" value={json}
          placeholder="Paste a report with version, revision and observations"
          onChange={e => { setJson(e.target.value); setError(""); }} />
        <div className="spread">
          <input type="file" accept=".json,application/json" aria-label="Choose report JSON" disabled={!!busy}
            onChange={async e => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setJson(""); setError(""); setBusy("Reading report…");
              try {
                if (file.size > 16777216) throw new Error();
                setJson(await file.text());
              } catch { setError("Couldn’t read this file. Choose a smaller JSON report or paste its contents."); }
              finally { setBusy(""); }
            }} />
          <Button appearance="primary" isDisabled={!json.trim() || !!busy} onClick={inspect}>Preview report</Button>
        </div>
      </>}
    </section>}
    {error && <div role="alert"><SectionMessage appearance="error"><p>{error}</p></SectionMessage></div>}
    <fieldset disabled={!!busy} className="bench"><Workbench key={live ? draft ? "draft" : "live" : "sample"}
      suite={suite} verdict={verdict} previous={draft ? live?.latest ?? undefined : previous}
      source={source} edit={live ? undefined : edit}
      open={live ? key => {
        setError("");
        setBusy("Opening Jira…");
        openIssue(suite.projectKey, key).catch(() => setError("Couldn’t open this issue. Check Jira access and allow the new tab."))
          .finally(() => setBusy(""));
      } : undefined}
      controls={live ? json === undefined && <Button appearance="primary" iconBefore={UploadIcon} isDisabled={!!busy || !suite.cases.length}
        onClick={() => { clear(); setJson(""); }}>Import report</Button> :
        <div className="actions">
          <div className="choices" role="group" aria-label="Run sample">
            <Button isSelected={local.mode === "before"} aria-pressed={local.mode === "before"} isDisabled={!!busy} onClick={() => run("before")}>Before · Refactor</Button>
            <Button isSelected={local.mode === "after"} aria-pressed={local.mode === "after"} isDisabled={!!busy} onClick={() => run("after")}>After · Fix</Button>
          </div>
          <Button appearance="primary" isDisabled={!!busy} iconBefore={RetryIcon} onClick={() => run(local.mode)}>Rerun</Button>
        </div>} /></fieldset>
  </main>;
}

void enableTheme().catch(() => { /* Keep the reset defaults if theme loading fails. */ });
createRoot(document.getElementById("root")!).render(<App />);
