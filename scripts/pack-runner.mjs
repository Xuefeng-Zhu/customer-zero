// Produce a compact, dependency-free runner. Verify the extracted files as a judge would.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {grade, parseCase, versionOf} from '../src/core.ts';
const files=['client/README.md','client/csv.ts','client/run.mts','src/contract.ts','src/core.ts','docs/judges.md','skills/customer-zero/SKILL.md'];
const dest=resolve('preview/Customer-Zero-runner.zip');
mkdirSync('preview',{recursive:true});
const work=mkdtempSync(join(tmpdir(),'customer-zero-pack-'));
try {
  const zip=join(work,'runner.zip');
  const instructions=readFileSync('docs/judges.md','utf8');
  const fixture=JSON.parse(instructions.split('```json\n')[1].split('\n')[0]);
  const cases=[parseCase('YOUR-1',JSON.stringify(fixture))];
  const suite={projectKey:'YOUR',version:versionOf(cases),cases};
  execFileSync('zip',['-q','-X',zip,...files]);
  execFileSync('unzip',['-q',zip],{cwd:work});
  writeFileSync(join(work,'suite.json'),JSON.stringify(suite));
  for(const [rev,actual,status] of [['before','42','blocked'],['after','00042','passed']]){
    const out=rev+'.json';
    execFileSync(process.execPath,['client/run.mts','--suite','suite.json','--sample',rev,'--out',out],{cwd:work,stdio:'pipe'});
    const report=JSON.parse(readFileSync(join(work,out),'utf8'));
    assert.deepEqual(report.observations,[{key:'YOUR-1',actual}]);
    assert.equal(grade(suite,report).status,status);
    console.log(rev,actual,status);
  }
  writeFileSync(dest,readFileSync(zip));
  console.log('Verified',dest);
} finally {
  rmSync(work,{recursive:true,force:true});
}
