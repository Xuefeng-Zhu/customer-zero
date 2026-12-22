// One-shot read-only check. Credentials live in process memory only.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import { verifyMcp } from './verify.mjs';

const original = JSON.parse(readFileSync(new URL('../../evidence/forge.json',import.meta.url)));
const saved = JSON.parse(readFileSync(new URL('../../evidence/codex-verdict.json',import.meta.url)));
const evidence = { ...original, suite: saved.suite, verdict: saved.latest, sampleVerdict: original.verdict };
const endpoint = new URL('https://mcp.atlassian.com/forge/cd066633-1d61-4c80-b55f-beb0e45c962d');
const state = randomBytes(32).toString('hex');
const code = Promise.withResolvers();
let clientInfo, tokens, verifier, authorizationUrl, origin, stage = 'initialization';
const callback = createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  if (req.method!=='GET' || req.headers.host !== new URL(origin).host) return res.writeHead(400).end();
  const u = new URL(req.url,origin);
  if (u.origin!==origin) return res.writeHead(400).end();
  if (u.pathname==='/start' && authorizationUrl) return res.writeHead(302,{Location:String(authorizationUrl)}).end();
  if (u.pathname==='/done') return res.end('Customer Zero received the authorization response. You can close this tab.');
  if (u.pathname!=='/callback' || u.searchParams.get('state')!==state) return res.writeHead(400).end();
  res.writeHead(303,{Location:'/done'}).end();
  code.resolve(u.searchParams.get('code'));
});
callback.listen(0,'127.0.0.1');
await once(callback,'listening');
origin='http://127.0.0.1:'+callback.address().port;
const redirectUrl=origin+'/callback';
const authProvider = {
  redirectUrl,
  clientMetadata: {client_name:'Customer Zero local acceptance',redirect_uris:[redirectUrl],
    response_types:['code'],grant_types:['authorization_code'],token_endpoint_auth_method:'none'},
  state:()=>state,
  clientInformation:()=>clientInfo,saveClientInformation:v=>{clientInfo=v},
  tokens:()=>tokens,saveTokens:v=>{tokens=v},
  codeVerifier:()=>verifier,saveCodeVerifier:v=>{verifier=v},
  redirectToAuthorization:url=>{
    if (url.protocol!=='https:' || !url.hostname.endsWith('.atlassian.com')) throw Error('Unexpected authorization server');
    authorizationUrl=url;
  },
};
const options = {authProvider, fetch:async (input,init)=>{
  const u=new URL(input.url??input);
  if(u.protocol!=='https:' || !u.hostname.endsWith('.atlassian.com')) throw Error('Unexpected host');
  const response=await fetch(input,init);
  console.log(stage,u.host,response.status);
  return response;
}};
const connect=()=>new StreamableHTTPClientTransport(endpoint,options);
let transport=connect();
const client=new Client({name:'customer-zero-local-check',version:'1.0.0'});
let timeout;
try {
  try { await client.connect(transport); }
  catch(e) {
    if (!(e instanceof UnauthorizedError) || !authorizationUrl) throw e;
    stage='authorization';
    console.log('Open',origin+'/start');
    timeout=setTimeout(()=>code.resolve(null),480000);
    const value = await code.promise;
    clearTimeout(timeout);
    if(!value) throw Error('Authorization not completed');
    stage='token exchange';
    await transport.finishAuth(value);
    stage='connect';
    transport=connect();
    await client.connect(transport);
  }
  stage='read-only verification';
  const result = process.argv.includes('--record')
    ? await (await import('./record.mjs')).recordRun(client, evidence, endpoint)
    : await verifyMcp(client,evidence,console.log);
  console.log('PASS',JSON.stringify(result));
} catch(e) {
  console.error('Failed at',stage,e.name,stage==='read-only verification' &&
    /^(Remote tool failed |Result differs for |Missing or ambiguous tool |Unexpected inputs for )\w+$/.test(e.message) ? e.message : '');
  process.exitCode=1;
} finally {
  clearTimeout(timeout);
  callback.close();
  await client.close();
}
