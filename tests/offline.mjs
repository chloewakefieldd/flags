import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const base=process.env.QA_URL||'http://127.0.0.1:4173';
for(const [name,engine] of [['chromium',chromium],['webkit',webkit]].filter(([name])=>!process.env.QA_BROWSER||name===process.env.QA_BROWSER)){
  const browser=await engine.launch();
  try{
    const context=await browser.newContext();
    const page=await context.newPage();
    await page.goto(base);
    await page.getByRole('button',{name:'How to play',exact:true}).click();
    await page.getByRole('button',{name:'Enable offline practice',exact:true}).click();
    await page.getByText(/Offline collection is ready/).waitFor({timeout:120000});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.getByRole('button',{name:'Close help'}).click();
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(()=>document.querySelector('.flag')?.dataset.fitted==='true');
    await page.getByRole('button',{name:'Skip',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.round').textContent.includes('02'));
    await page.waitForFunction(()=>document.querySelector('.flag')?.dataset.fitted==='true');
    await context.close();
    console.log('PASS '+name+' offline practice');
  }finally{await browser.close();}
}
