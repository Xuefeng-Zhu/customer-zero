import { isDeepStrictEqual as same } from 'node:util';

const required = {
  find_customer_regressions: ['projectKey'],
  get_reproduction_case: ['projectKey', 'issueKey'],
  get_customer_contracts: ['projectKey'],
  get_change_verdict: ['projectKey'],
  report_test_results: ['projectKey', 'reportJson'],
};

export async function verifyMcp(client, evidence, info=()=>{}, viewer=null) {
  const {suite, verdict} = evidence;
  if (suite.projectKey !== 'MOBL' || !same(suite.cases.map(c=>c.key), ['MOBL-61','MOBL-62']))
    throw Error('Unexpected fixture');
  await viewer?.request("tools/list", {});
  const tools = [];
  let cursor;
  do {
    const page = await client.listTools(cursor ? {cursor} : {});
    tools.push(...page.tools);
    cursor = page.nextCursor;
    if (tools.length > 50 || (cursor && !page.tools.length)) throw Error('Unexpected pagination');
  } while (cursor);
  info('Inventory', tools.map(({name,inputSchema:s})=>({
    name, args:Object.keys(s.properties??{}),required:s.required,
  })));
  const names = {};
  for (const [id, inputs] of Object.entries(required)) {
    const matches = tools.filter(t=>t.name===id+'_development');
    if (matches.length !== 1) throw Error('Missing or ambiguous tool ' + id);
    const { name, inputSchema } = matches[0];
    if (!inputs.every(k=>inputSchema.properties?.[k]?.type==='string') ||
        inputSchema.required?.some(k=>!inputs.includes(k))) throw Error('Unexpected inputs for ' + id);
    names[id] = name;
  }
  await viewer?.received(Object.values(names));
  async function read(id, args, expected) {
    if (!Object.hasOwn(required,id) || id === 'report_test_results') throw Error('Read-only check');
    const params = {name:names[id], arguments:args};
    await viewer?.request('tools/call', params);
    const response = await client.callTool(params);
    info('Received',id,response.isError?'error':'ok',response.content?.map(p=>p.type));
    if (response.isError) {
      const known = ['Authenticated Forge user required', 'Invalid action inputs', 'Jira search failed', 'No visible Done', 'Incomplete Jira', 'Invalid Jira project key', 'Case unavailable', 'not authorized', 'consent', 'permission', 'internal server error'];
      info('Error category',known.find(k=>JSON.stringify(response.content).toLowerCase().includes(k.toLowerCase()))??'unspecified');
      throw Error('Remote tool failed ' + id);
    }
    const values = [];
    if (response.structuredContent) values.push(response.structuredContent);
    for (const part of response.content ?? []) {
      if (part.type !== 'text') continue;
      try {
        const data=JSON.parse(part.text);
        values.push(typeof data==='string' ? JSON.parse(data) : data);
      } catch { /* Ignore non-JSON explanations. */ }
    }
    const actual = Array.isArray(expected) && same(values,expected) ? values :
      values.flatMap(v=>[v,v?.result,v?.data]).find(v=>same(v,expected));
    if (actual === undefined) {
      info('Unexpected JSON structure',values.map(v=>Object.keys(v??{}).slice(0,12)));
      throw Error('Result differs for ' + id);
    }
    // Only decoded replies that match the reviewed synthetic export go to the viewer.
    await viewer?.received(actual);
  }
  const project = {projectKey:'MOBL'};
  const checks = [
    ['find_customer_regressions',project,suite.cases.map(({key,title})=>({key,title}))],
    ['get_reproduction_case',{...project,issueKey:'MOBL-61'},suite.cases[0]],
    ['get_customer_contracts',project,suite],
    ['get_change_verdict',project,{suite,latest:verdict}],
  ];
  let failure;
  for (const [id,args,expected] of checks) {
    try { await read(id,args,expected); info('Verified',id); }
    catch (e) { if (viewer) throw e; failure ??= e; info('Failed',id); }
  }
  if (failure) throw failure;
  return { tools: Object.keys(names), version:suite.version, passed:verdict.passed, total:suite.cases.length, revision:verdict.revision };
}
