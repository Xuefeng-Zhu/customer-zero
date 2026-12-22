import { chromium } from "playwright-core"
import { strict as assert } from "node:assert"
import { mkdir, readFile } from "node:fs/promises"
const browser = await chromium.launch({channel:"chrome",headless:true})
try{
 await mkdir(".playwright",{recursive:true})
 for (const width of [1260,850,390]){
  const page=await browser.newPage({viewport:{width,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(3500)
  await page.goto(new URL('../preview/Customer-Zero.html', import.meta.url).href)
  const button=name=>page.getByRole("button",{name})
  const score=s=>page.getByText(s,{exact:true}).waitFor()
  const full=async s=>{await page.screenshot({path:'.playwright/'+width+s+'.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)}
  await score('4/6 passed')
  await full('-before')
  await button('Setup').click()
  const runnerDown=page.waitForEvent('download')
  await button('Download runner ZIP').click()
  const zip=await runnerDown
  assert.equal(zip.suggestedFilename(),'Customer-Zero-runner.zip')
  assert.deepEqual(await readFile(await zip.path()),await readFile('preview/Customer-Zero-runner.zip'))
  await button('Close').click()
  await button(/Failures/).click()
  assert.equal(await page.locator('.case').count(),2)
  await button(/SUP-3291/).click()
  await page.locator('#actual').fill('2026-04-01')
  await button('Regrade').click()
  await score('5/6 passed')
  await button('Rerun').click()
  await score('4/6 passed')
  await button('After').click()
  await score('6/6 passed')
  if(await button(/Show all/).isVisible())await button(/Show all/).click()
  await full('-after')
  const down=page.waitForEvent('download')
  await button(/Export evidence/).click()
  const ev=JSON.parse(await readFile(await (await down).path(),'utf8'))
  assert.equal(ev.verdict.passed,6)
  assert.equal(ev.previous.failed,2)
  await button(/Load live/).click()
  await page.getByRole('alert').waitFor()
  await score('6/6 passed')
  assert.deepEqual(errors,[])
  console.log('PASS',width,'runner ZIP, offline sample, filters, edit, rerun, fix, export, Forge unavailable')
  await page.close()
 }
}finally{await browser.close()}
