import assert from 'node:assert/strict';
import {writeFileSync,renameSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {webkit} from 'playwright-core';
import {closeManagedServer} from './qa-browser.mjs';
const dir=process.env.RUNNER_TEMP;
assert.ok(dir,'runner temporary directory required');
const mark=(name,value)=>{
  const path=join(dir,name);
  writeFileSync(path+'.tmp',value+'\n',{mode:0o600});
  renameSync(path+'.tmp',path);
};
const started=Date.now();
const timing=label=>console.log(label+': '+(Date.now()-started)+'ms since preflight start');
let stop=false,server,passed=false,failed=false;
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{stop=true;});
try{
  server=await webkit.launchServer({headless:true,host:'127.0.0.1',timeout:10000});
  timing('WebKit server launched');
  const browser=await webkit.connect(server.wsEndpoint(),{timeout:10000});
  timing('Browser connection established');
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    timing('Context created');
    const page=await context.newPage();
    timing('Page created');
    page.setDefaultTimeout(5000);
    page.setDefaultNavigationTimeout(5000);
    await page.setContent('<img src="data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2210%22%20height=%2210%22/%3E">');
    await page.waitForFunction(()=>document.querySelector('img').naturalWidth===10,undefined,{timeout:5000});
    assert.equal(page.viewportSize().width,390);
    timing('SVG and viewport checks passed');
  }finally{await context.close();}
  timing('Smoke context closed');
  assert.ok(!stop,'preflight cancelled');
  mark('qa-webkit-endpoint',server.wsEndpoint());
  passed=true;
  console.log('Native WebKit smoke test passed; keeping verified server for QA');
  const deadline=Date.now()+360000;
  while(!stop&&!existsSync(join(dir,'qa-webkit-stop'))&&Date.now()<deadline)await sleep(100);
  if(!stop&&!existsSync(join(dir,'qa-webkit-stop')))throw Error('WebKit server lifetime expired');
}catch(error){
  console.error(error);
  failed=true;
}finally{
  if(server){
    try{await closeManagedServer(server);timing('Managed server closed');}
    catch(error){console.error(error);failed=true;}
  }
  mark('qa-webkit-finished',passed&&!failed?'success':'failure');
}
if(failed)process.exitCode=1;
