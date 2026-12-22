// Two synthetic contracts from the development-site Jira exercise.
// Run offline. This script does not contact Atlassian.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { grade, versionOf } from '../src/core.ts';
import { readFileSync } from 'node:fs';
const cases = [
  {key:'MOBL-61',title:'Export keeps customer identifiers',rule:'Keep every leading zero.',input:{kind:'id',value:'00009021'},expected:'00009021'},
  {key:'MOBL-62',title:'Orders keep the original local day',rule:'Keep the date at the original UTC offset.',input:{kind:'date',value:'2026-12-22T23:50:00-08:00'},expected:'2026-12-22'},
];
const suite={projectKey:'MOBL',version:versionOf(cases),cases};
const live = process.argv[2] ? JSON.parse(readFileSync(process.argv[2],'utf8')) : suite;
assert.deepEqual(live,suite);
for (const mode of ['before','after']) {
 const report=JSON.parse(execFileSync(process.execPath,['client/run.mts','--suite','-','--sample',mode],{input:JSON.stringify(live),encoding:'utf8'}));
 const verdict=grade(live,report);
 assert.equal(verdict.failed,mode==='before'?2:0);
 assert.equal(verdict.untested,0);
 console.log(JSON.stringify(report))
}
