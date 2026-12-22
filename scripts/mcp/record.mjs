import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { grade } from '../../src/core.ts';
import { verifyMcp } from './verify.mjs';

const runner=fileURLToPath(new URL('../../client/run.mts',import.meta.url));
function runLocal(suite, version){
  const result=execFileSync(process.execPath,[runner,'--suite','-','--sample',version],{
    input:JSON.stringify(suite),encoding:'utf8',stdio:'pipe',timeout:5000,
  });
  return grade(suite,JSON.parse(result));
}

export async function recordRun(client,evidence,endpoint){
  const live=endpoint instanceof URL;
  const captureDir=process.env.CZ_CAPTURE_DIR;
  const {startCapture}=await import(process.env.CZ_CAPTURE_MODULE);
  const browser=await chromium.launch({channel:'chrome',headless:true});
  let capture,success=false;
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
    await page.route(/^https?:/,route=>route.abort());
    let pending,local,receivedAt;
    const log=[];
    const hold=ms=>delay(live?ms:250);
    await page.exposeFunction('getRequest',()=>pending.display);
    // The page cannot supply method names, arguments or additional calls.
    await page.exposeFunction('executeRequest',async()=>{
      const job=pending;
      if(!job||job.started) throw Error('Unexpected request');
      job.started=true;
      job.at=performance.now();
      job.start.resolve();
      return job.result.promise;
    });
    await page.goto(new URL('./viewer.html',import.meta.url).href);
    await page.evaluate(([h,l])=>window.start(h,l),[endpoint?.hostname,live]);
    capture=await startCapture(page,captureDir);
    await page.mouse.move(720,170);
    await hold(4200);
    const viewer={
      async request(method,params){
        const display=method==='local'?
          {method:'NODE',name:'client/run.mts  --suite -  --sample before',args:'client/run.mts  --suite -  --sample after'}:
          {method,name:params.name??'',args:JSON.stringify(params.arguments??{})};
        pending={method,params,display,start:Promise.withResolvers(),result:Promise.withResolvers()};
        const box=await page.getByRole('button').boundingBox();
        await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:10});
        await hold(320);
        await page.getByRole('button').click({timeout:4000});
        const limit=setTimeout(()=>pending.start.reject(Error('Input timed out')),5000);
        try{await pending.start.promise}finally{clearTimeout(limit)}
      },
      async received(data){
        const ms=Math.max(1,Math.round(performance.now()-pending.at));
        receivedAt=Date.now();
        const i=log.length;
        // The sample and Codex implementations use different revision names.
        // verifyMcp has already checked the exact saved revision and full verdict.
        if(i===5 && !same({...local.after,revision:data.latest.revision},data.latest)) throw Error('Saved result differs from local run');
        log.push({method:pending.method,params:pending.params,elapsedMs:ms,decodedResult:data});
        pending.result.resolve({data,ms});
        await page.waitForFunction(n=>window.finishedStep===n,i,{timeout:5000});
        await page.mouse.move(1170,553,{steps:8});
        log[i].displayedAt=await page.evaluate(()=>performance.timeOrigin+performance.now());
        await page.screenshot({path:join(captureDir,'step-'+i+'.png')});
        await hold([5600,5000,6300,5700,7200,7600][i]);
        if(i===3){
          await viewer.request('local',{runner:'client/run.mts',samples:['before','after']});
          local={before:runLocal(data,'before'),after:runLocal(data,'after')};
          if(!same(local.before,evidence.previous)||!same(local.after,evidence.sampleVerdict??evidence.verdict)) throw Error('Local mismatch');
          await viewer.received(local);
        }
      }
    };
    const result=await verifyMcp(client,evidence,console.log,viewer);
    if(log.length!==6)throw Error('Incomplete capture');
    writeFileSync(join(captureDir,'calls.json'),JSON.stringify({
      server:live?endpoint.href:'offline fixture',lastResponse:new Date(receivedAt).toISOString(),
      format:'Reviewed decoded values. The inventory lists matching tool names only.',log,
    },null,2));
    success=true;
    return result;
  } finally {
    try{
      await capture?.stop(live?'Read synthetic cases via the Atlassian Forge MCP endpoint':'Offline rehearsal',
        success?'Four read results and two local serializer runs verified':'Incomplete capture');
    }finally{await browser.close()}
  }
}
