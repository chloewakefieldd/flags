import {openPractice} from './open-practice.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium,webkit} from 'playwright';
import {launchQaBrowser} from './qa-browser.mjs';
const root=resolve('dist');
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.txt':'text/plain'};
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]].filter(([name])=>!process.env.QA_BROWSER||name===process.env.QA_BROWSER)){
  // Stop a real origin rather than using WebKit's offline emulation.
  const requested=new Set(),failedRequests=[];
  const server=createServer(async(req,res)=>{
    try{
      const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      requested.add(pathname);
      let path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
      if(!path.startsWith(root+sep))throw Error('Outside document root');
      if((await stat(path)).isDirectory())path=resolve(path,'index.html');
    const data=await readFile(path);
      res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(data);
    }catch{failedRequests.push(req.url);res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  const stop=()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
  const {browser,close:closeBrowser}=await launchQaBrowser(engine);
  try{
    const context=await browser.newContext();
    const page=await context.newPage();
    await openPractice(page,base);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('tab',{name:'Preferences',exact:true}).click();
    await page.getByRole('button',{name:'Enable offline practice',exact:true}).click();
    try{
      await page.waitForFunction(()=>{const status=document.querySelector('.offline-settings [role="status"]');return status&&!status.textContent.startsWith('Preparing');},undefined,{timeout:125000,polling:250});
    }catch(error){
      const state=await page.evaluate(async()=>{
        const registration=await Promise.race([navigator.serviceWorker.getRegistration('/'),new Promise(resolve=>setTimeout(()=>resolve(null),1000))]);
        const keys=await caches.keys();
        const inventories=await Promise.all(keys.map(async key=>({key,entries:(await (await caches.open(key)).keys()).length})));
        return {status:document.querySelector('.offline-settings [role="status"]')?.textContent,installing:registration?.installing?.state,waiting:registration?.waiting?.state,active:registration?.active?.state,controller:navigator.serviceWorker.controller?.state,inventories};
      }).catch(error=>({diagnosticError:error.message}));
      console.error('Offline diagnostics',JSON.stringify({state,requested:requested.size,failedRequests}));
      throw error;
    }
    const offlineStatus=await page.locator('.offline-settings [role="status"]').innerText();
    assert.match(offlineStatus,/Offline collection is ready/,'offline installation result: '+offlineStatus);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const inventory=await page.evaluate(async()=>{
      const keys=await caches.keys(), cache=await caches.open(keys.find(k=>k.startsWith('flags-offline-')));
      const paths=(await cache.keys()).map(r=>new URL(r.url).pathname);
      return {flags:paths.filter(p=>/^\/flags\/.*\.svg$/.test(p)).length,outlines:paths.filter(p=>/^\/geography\/.*\.json$/.test(p)).length,html:paths.includes('/index.html')};
    });
    assert.deepEqual(inventory,{flags:195,outlines:195,html:true});
    await page.getByRole('button',{name:'Close settings'}).click();
    await stop();
    await assert.rejects(fetch(base,{signal:AbortSignal.timeout(3000)}));
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('flags-app-v2')).session.target);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('.flag')?.dataset.fitted==='true');
    assert.equal(await page.locator('.flag').getAttribute('src'),'/flags/'+saved+'.svg');
    await page.getByRole('button',{name:'Skip',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.round').textContent.includes('02'));
    await page.waitForFunction(()=>document.querySelector('.flag')?.dataset.fitted==='true');
    await page.waitForFunction(()=>!!document.querySelector('.world path'));
    const current=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')).session.target);
    await page.locator('#country-name').fill(countries.find(country=>country.id===current).name);
    await page.getByRole('button',{name:'Check answer',exact:true}).click();
    await page.locator('.flag-facts[data-country="'+current+'"]').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Country explorer',exact:true}).click();
    await page.getByRole('heading',{name:'Country explorer',exact:true}).waitFor();
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('heading',{name:'Statistics',exact:true}).waitFor();
    await context.close();
    console.log('PASS '+name+' offline practice with origin disconnected');
  }finally{await closeBrowser();if(server.listening)await stop();}
}
