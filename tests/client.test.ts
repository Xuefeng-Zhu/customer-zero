import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { grade } from "../src/core";
import { runSample, sampleSuite } from "../src/sample";

const runner = fileURLToPath(new URL("../client/run.mts", import.meta.url));
const json = JSON.stringify(sampleSuite);
function cli(args: string[], input = json) {
  return spawnSync(process.execPath, [runner, ...args], { encoding: "utf8", input, timeout: 5000 });
}

it.each(["before", "after"] as const)("matches browser observations for %s", mode => {
  const result = cli(["--suite", "-", "--sample", mode]);
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual(runSample(mode));
});

it("runs a local async adapter with input only, and refuses to overwrite", () => {
  const dir = mkdtempSync(join(tmpdir(), "cz-"));
  try {
    const suite = join(dir, "suite.json");
    const adapter = join(dir, "local #1.mjs");
    const out = join(dir, "report.json");
    writeFileSync(suite, json);
    writeFileSync(adapter, 'export async function serialize(input) { return Object.keys(input).sort().join(",") + input.value }');
    const args = ["--suite", suite, "--adapter", adapter, "--revision", "dev", "--out", out];
    const result = cli(args);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe("");
    const contents = readFileSync(out, "utf8");
    const report = JSON.parse(contents);
    expect(report.revision).toBe("dev");
    expect(grade(sampleSuite, report).rows[0].actual).toBe("kind,value000731");
    expect(cli(args).status).toBe(1);
    expect(readFileSync(out, "utf8")).toBe(contents);
    for (const code of ['return 123', 'throw Error("private-data")']) {
      writeFileSync(adapter, 'export function serialize() { ' + code + ' }');
      const failed = cli(args.slice(0, -2));
      expect(failed.status).toBe(1);
      expect(failed.stdout).toBe("");
      expect(failed.stderr).not.toContain("private-data");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("rejects ambiguous options and malformed or extended suites without echoes", () => {
  const args = ["--suite", "-", "--sample", "after"];
  expect(cli([...args, "--adapter", "x"]).status).toBe(2);
  expect(cli(["--suite", "-", "--adapter", "x"]).status).toBe(2);
  for (const invalid of ["private-data", JSON.stringify({ ...sampleSuite, adapter: "private-data" }),
    '{"version":"private-data",' + json.slice(1)]) {
    const result = cli(args, invalid);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).not.toContain("private-data");
  }
});
