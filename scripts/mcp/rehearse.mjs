import {readFileSync} from 'node:fs';
import {recordRun} from './record.mjs';
const evidence=JSON.parse(readFileSync(new URL('../../evidence/forge.json',import.meta.url)));
const {suite,verdict}=evidence;
const tools=['find_customer_regressions','get_reproduction_case','get_customer_contracts','report_test_results','get_change_verdict'].map(id=>{
  const fields=['projectKey',...(id==='report_test_results'?['reportJson']:id==='get_reproduction_case'?['issueKey']:[])];
  return {name:id+'_development',inputSchema:{required:fields,properties:Object.fromEntries(fields.map(k=>[k,{type:'string'}]))}};
});
const values=[suite.cases.map(({key,title})=>({key,title})),suite.cases[0],suite,null,{suite,latest:verdict}];
await recordRun({
  listTools:async()=>({tools}),
  callTool:async({name})=>{
    const v=values[tools.findIndex(t=>t.name===name)];
    if(!v) throw Error('Not a read method');
    return {content:[{type:'text',text:JSON.stringify(v)}]};
  }
},evidence);
