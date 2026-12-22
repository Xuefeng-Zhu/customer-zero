import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { verifyMcp } from './verify.mjs';

const evidence = JSON.parse(readFileSync(new URL('../../evidence/forge.json', import.meta.url)));
const {suite,verdict} = evidence;
const schema = {
  find_customer_regressions: ['projectKey'],
  get_reproduction_case: ['projectKey','issueKey'],
  get_customer_contracts: ['projectKey'],
  get_change_verdict: ['projectKey'],
  report_test_results: ['projectKey','reportJson'],
};
const tools = Object.entries(schema).map(([name,required]) => ({
  name:name+'_development', inputSchema:{type:'object',required,
    properties:Object.fromEntries(required.map(key=>[key,{type:'string'}]))}
}));

test('SDK roundtrip discovers five actions, sends only four reads and checks both cases', async t=>{
  const server = new Server({name:'fixture',version:'1.0.0'},{capabilities:{tools:{}}});
  const client = new Client({name:'read-only',version:'1.0.0'});
  t.after(async()=>{await client.close(); await server.close()});
  const calls=[];
  server.setRequestHandler(ListToolsRequestSchema,async ({params})=>params?.cursor ?
    {tools:tools.slice(2)} : {tools:tools.slice(0,2),nextCursor:'second'});
  server.setRequestHandler(CallToolRequestSchema,async ({params})=>{
    calls.push(params);
    const values = {
      find_customer_regressions_development:suite.cases.map(({key,title})=>({key,title})),
      get_reproduction_case_development:suite.cases[0],
      get_customer_contracts_development:suite,
      get_change_verdict_development:{suite,latest:verdict},
    };
    return {content:[{type:'text',text:JSON.stringify(values[params.name])}]};
  });
  const [a,b]=InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  const result=await verifyMcp(client,evidence);
  assert.equal(result.passed,2);
  assert.deepEqual(calls.map(p=>p.name),tools.slice(0,4).map(t=>t.name));
  assert.deepEqual(calls.map(p=>p.arguments),[
    {projectKey:'MOBL'},{projectKey:'MOBL',issueKey:'MOBL-61'},{projectKey:'MOBL'},{projectKey:'MOBL'}
  ]);
});

test('rejects missing and ambiguous tools before any call', async()=>{
  for(const inventory of [tools.slice(0,4),tools.concat(tools[0]),
    tools.map(t=>({...t,name:t.name.replace('_development','')}))]) {
    await assert.rejects(verifyMcp({listTools:async()=>({tools:inventory})},evidence), /Missing or ambiguous/);
  }
});

test('rejects a server error or a different result without echoing content', async()=>{
  for(const isError of [true,false]){
    const client={listTools:async()=>({tools}), callTool:async()=>({isError,content:[{type:'text',text:'untrusted'}]})};
    await assert.rejects(verifyMcp(client,evidence), e=>!e.message.includes('untrusted') && /find_customer_regressions/.test(e.message));
  }
});

test('the new live readback matches the sample outcomes with its own exact revision', async()=>{
  const snapshot=JSON.parse(readFileSync(new URL('../../evidence/codex-verdict.json',import.meta.url)));
  assert.deepEqual(snapshot,{suite,latest:{...verdict,revision:'codex-fix'}});
  const reads={
    find_customer_regressions_development:suite.cases.map(({key,title})=>({key,title})),
    get_reproduction_case_development:suite.cases[0],
    get_customer_contracts_development:suite,
    get_change_verdict_development:snapshot,
  };
  const client={
    listTools:async()=>({tools}),
    callTool:async({name})=>({content:[{type:'text',text:JSON.stringify(reads[name])}]}),
  };
  const current={suite,verdict:snapshot.latest};
  assert.equal((await verifyMcp(client,current)).revision,'codex-fix');
  await assert.rejects(verifyMcp(client,evidence),/Result differs for get_change_verdict/);
});
