#!/usr/bin/env node
import { open, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
// Node loads the TypeScript sources directly. The browser compiler uses extensionless imports.
const { grade, parseData, validateSuite }: typeof import("../src/core") = await import(new URL("../src/core.ts", import.meta.url).href);
const { before, after }: typeof import("./csv") = await import(new URL("./csv.ts", import.meta.url).href);

const usage = `Usage: node client/run.mts --suite FILE (--sample before|after | --adapter FILE --revision NAME) [--out NEW_FILE]
Use --suite - for stdin. Without --out the report goes to stdout.`;

function options(args: string[]) {
  const flags = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i];
    const value = args[i + 1];
    if (!["--suite", "--sample", "--adapter", "--revision", "--out"].includes(name)
        || flags.has(name) || !value || value.startsWith("--")) return;
    flags.set(name, value);
  }
  const sample = flags.get("--sample");
  const adapter = flags.get("--adapter");
  const revision = flags.get("--revision") ?? sample;
  const suite = flags.get("--suite");
  if (!suite || Boolean(sample) === Boolean(adapter)
      || (sample && sample !== "before" && sample !== "after")
      || !revision || !revision.trim() || revision.length > 128) return;
  return { suite, sample, adapter, revision, out: flags.get("--out") };
}

async function readSuite(file: string) {
  const handle = file === "-" ? null : await open(file, "r");
  try {
    const source = handle ? handle.createReadStream({ autoClose: false }) : process.stdin;
    const chunks = [];
    let bytes = 0;
    for await (const chunk of source) {
      bytes += chunk.length;
      if (bytes > 4194304) throw new Error();
      chunks.push(chunk);
    }
    return validateSuite(parseData(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))));
  } finally {
    await handle?.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") return console.log(usage);
  const opts = options(args);
  if (!opts) {
    process.exitCode = 2;
    return console.error(usage);
  }
  let problem = "Cannot read suite. Check the file, UTF-8 JSON and Suite fields.";
  try {
    const suite = await readSuite(opts.suite);
    problem = "Cannot load adapter. Check the local path and named serialize export.";
    const serialize: (input: import("../src/contract").Input) => unknown = opts.adapter
      ? (await import(pathToFileURL(resolve(opts.adapter)).href)).serialize
      : opts.sample === "before" ? before : after;
    if (typeof serialize !== "function") throw new Error();
    const observations = [];
    for (const { key, input } of suite.cases) {
      problem = "Serialization failed for " + key + ". Expected a string of at most 1026 characters.";
      const actual = await serialize({ ...input });
      if (typeof actual !== "string" || actual.length > 1026) throw new Error();
      observations.push({ key, actual });
    }
    const report = { version: suite.version, revision: opts.revision, observations };
    grade(suite, report);
    const json = JSON.stringify(report, null, 2) + "\n";
    problem = "Cannot write report. Use a new file in a writable directory.";
    if (opts.out) await writeFile(opts.out, json, { flag: "wx", mode: 0o600 });
    else process.stdout.write(json);
  } catch {
    process.exitCode = 1;
    console.error(problem);
  }
}

await main();
