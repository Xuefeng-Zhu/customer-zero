import { useEffect, useRef, useState } from "react";
import Button from "@atlaskit/button/new";
import Badge from "@atlaskit/badge";
import Heading from "@atlaskit/heading";
import Lozenge from "@atlaskit/lozenge";
import TextArea from "@atlaskit/textarea";
import ArrowRightIcon from "@atlaskit/icon/core/arrow-right";
import DownloadIcon from "@atlaskit/icon/core/download";
import EditIcon from "@atlaskit/icon/core/edit";
import LinkExternalIcon from "@atlaskit/icon/core/link-external";
import type { Result, Suite, Verdict } from "../contract";
import { difference } from "./model";

const labels = { pass: "Passed", fail: "Failed", untested: "Untested" };
const appearances = { pass: "success", fail: "removed", untested: "default" } as const;
function Status({ status }: { status: Result["status"] }) {
  return <Lozenge appearance={appearances[status]}>{labels[status]}</Lozenge>;
}

function download(filename: string, data: Suite | { source: string; suite: Suite; verdict: Verdict; previous?: Verdict }) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)],
    { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Props = {
  suite: Suite;
  verdict: Verdict;
  previous?: Verdict;
  source: string;
  edit?: (key: string, actual: string) => void;
  open?: (key: string) => void;
  controls?: React.ReactNode;
};

export function Workbench({ suite, verdict, previous, source, edit, open, controls }: Props) {
  const { rows, passed, failed, untested, revision } = verdict;
  const [filter, setFilter] = useState<"all" | "fail" | "untested">("all");
  const [selected, select] = useState(() => rows.find(row => row.status === "fail")?.key ?? rows[0]?.key);
  const detail = useRef<HTMLElement>(null);
  useEffect(() => {
    setFilter("all");
  }, [revision, verdict.version]);
  const filtered = rows.filter(row => filter === "all" || row.status === filter);
  const current = filtered.find(row => row.key === selected)
    ?? filtered.find(row => row.status === "fail") ?? filtered[0];
  const prior = previous?.rows.find(row => row.key === current?.key);
  const headline = !rows.length ? "No cases" : failed ? failed + (failed === 1 ? " regression" : " regressions")
    : untested ? untested + " untested" : "All cases passed";
  const tone = failed ? "fail" : untested || !rows.length ? "untested" : "pass";
  function choose(key: string) {
    select(key);
    if (window.matchMedia("(max-width: 740px)").matches) {
      requestAnimationFrame(() => {
        detail.current?.focus({ preventScroll: true });
        detail.current?.scrollIntoView({ block: "start" });
      });
    }
  }
  return <>
    <section className="summary" aria-label="Verdict">
      <div className="actions" aria-live="polite">
        <Lozenge appearance={appearances[tone]}>{rows.length ? verdict.status : "Empty suite"}</Lozenge>
        <Heading as="h2" size="medium">{headline}</Heading>
      </div>
      <div className="meter">
        <div className="spread"><strong>{passed}/{rows.length} passed</strong>
          {previous && <span>Previously {previous.passed}/{previous.rows.length}</span>}
          {!previous && !!untested && <span>{untested} untested</span>}
        </div>
        <div className="segments" role="img" aria-label={rows.map(r => r.key + ' ' + labels[r.status]).join(', ') || "No cases"}>
          {rows.map(r => <span key={r.key} className={r.status} title={r.key + ' · ' + labels[r.status]} />)}
        </div>
      </div>
      {controls}
    </section>
    <div className="metadata spread">
      <div><b>{source}</b>{revision && <> · Revision <code>{revision}</code></>} · Suite <code>{suite.version}</code></div>
      <div className="actions">
        <Button appearance="subtle" iconBefore={DownloadIcon} onClick={() => download("suite.json", suite)}>Download suite JSON</Button>
        <Button appearance="subtle" iconBefore={DownloadIcon} onClick={() =>
          download("customer-zero-" + suite.projectKey + "-evidence.json", { source, suite, verdict, previous })}>Export evidence JSON</Button>
      </div>
    </div>
    {!rows.length ? <p className="panel empty">Resolve a Jira issue with the cz-case label and valid case JSON, then refresh. See Setup for an example.</p> :
    <div className="workspace">
      <section className="panel cases" aria-label="Test cases">
        <div className="filters" role="group" aria-label="Filter cases">
          {(["all", "fail", "untested"] as const).map(k =>
            <Button key={k} appearance="subtle" spacing="compact" isSelected={filter === k} aria-pressed={filter === k} onClick={() => {
              if (k !== "all" && !rows.some(r => r.key === selected && r.status === k)) {
                select(rows.find(r => r.status === k)?.key ?? selected);
              }
              setFilter(k);
            }}>
              {k === "all" ? "All" : k === "fail" ? "Failures" : "Untested"}
              {" "}<Badge>{k === "all" ? rows.length : k === "fail" ? failed : untested}</Badge>
            </Button>)}
        </div>
        <div className="caseList">
          {filtered.map(r => <button key={r.key} className="case" aria-pressed={r === current} onClick={() => choose(r.key)}>
            <span className="spread"><span className="issue">{r.key}</span><Status status={r.status} /></span>
            <span>{r.title}</span>
          </button>)}
        </div>
        {!filtered.length && <div className="empty">No matching cases. <Button appearance="subtle" onClick={() => setFilter("all")}>Show all</Button></div>}
      </section>
      <section ref={detail} tabIndex={-1} className="panel detail" aria-label="Case evidence">
        {current ? <>
          <div className="spread">
            {open ? <Button appearance="subtle" iconAfter={LinkExternalIcon} onClick={() => open(current.key)}>{current.key} Open in Jira</Button>
              : <span className="issue">{current.key}</span>}
            <Status status={current.status} />
          </div>
          <Heading as="h3" size="medium">{current.title}</Heading>
          <div className="customerRule">
            <Heading as="h4" size="xxsmall">Customer rule</Heading>
            <p className="rule">{current.rule}</p>
          </div>
          <Evidence row={current} />
          {prior && <div className="comparison">
            <div><Heading as="h4" size="xxsmall">Previous · {previous?.revision}</Heading><Status status={prior.status} /><code>{prior.actual === null ? "—" : JSON.stringify(prior.actual)}</code></div>
            <ArrowRightIcon label="" />
            <div><Heading as="h4" size="xxsmall">{current.actual === prior.actual ? "Current · unchanged" : "Current · changed"}</Heading><Status status={current.status} /><code>{current.actual === null ? "—" : JSON.stringify(current.actual)}</code></div>
          </div>}
          {edit && <Sandbox key={current.key} row={current} edit={(key, actual) => { select(key); setFilter("all"); edit(key, actual); }} />}
        </> : <p className="empty">Select another filter to inspect a case.</p>}
      </section>
    </div>}
  </>;
}

function Evidence({ row }: { row: Result }) {
  const { expected, actual, input, status } = row;
  const parts = status === "fail" && actual !== null ? difference(expected, actual) : null;
  return <div className="evidence">
    <div><span>Input <small>{input.kind}</small></span><code>{JSON.stringify(input.value)}</code></div>
    {[expected, actual].map((value, i) => <div key={i} className={i ? status : "expected"}>
      <span>{i ? "Actual" : "Expected"}</span>
      <code>{value === null ? "No observation" : parts
        ? <>{parts[i][0]}<mark>{parts[i][1]}</mark>{parts[i][2]}</>
        : JSON.stringify(value)}</code>
    </div>)}
  </div>;
}

function Sandbox({ row, edit }: { row: Result; edit: NonNullable<Props["edit"]> }) {
  const [value, change] = useState(row.actual ?? "");
  useEffect(() => { change(row.actual ?? ""); }, [row]);
  return <form className="sandbox" onSubmit={e => { e.preventDefault(); edit(row.key, value); }}>
    <label htmlFor="actual"><EditIcon label="" size="small" />Edit actual <span>Local sandbox</span></label>
    <div className="editRow"><TextArea id="actual" isMonospaced maxLength={1026} minimumRows={1} spellCheck={false} value={value} onChange={e => change(e.target.value)} />
      <Button appearance="primary" isDisabled={value === row.actual} type="submit">Regrade</Button></div>
    {value !== row.actual && <p>Enter the raw value without JSON escaping. Rerun resets all edits.</p>}
  </form>;
}
