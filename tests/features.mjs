import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const base=process.env.QA_URL||'http://127.0.0.1:4173';
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
  const browser=await engine.launch({headless:true});
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base);
    const settings=page.getByRole('button',{name:'Practice settings',exact:true});
    await settings.click();
    await page.getByLabel('Clues',{exact:true}).selectOption('flag');
    await page.getByLabel('Region',{exact:true}).selectOption('Oceania');
    await page.getByLabel('Practice mode',{exact:true}).selectOption('complete');
    await page.getByLabel('Multiple-choice alternatives',{exact:true}).selectOption('similar');
    await page.getByLabel('Typed answer spelling',{exact:true}).selectOption('flexible');
    await page.getByRole('button',{name:'Apply settings'}).click();
    await page.waitForFunction(()=>document.querySelector('.clues-flag .flag')?.dataset.fitted==='true');
    assert.equal(await page.locator('.world').count(),0);
    const ids=new Set(['au','fj','ki','mh','fm','nr','nz','pw','pg','ws','sb','to','tv','vu']);
    const visited=new Set();
    async function capture(){
      const src=await page.locator('.flag').getAttribute('src');
      const id=src.split('/').at(-1).split('.')[0];
      assert.ok(ids.has(id));assert.ok(!visited.has(id),'no repeated country in completion mode');
      visited.add(id);
    }
    await capture();
    await page.getByRole('button',{name:'Reveal answer',exact:true}).click();
    assert.ok(await page.locator('.revealed-answer').isVisible());
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    for(let i=1;i<14;i++){
      await page.waitForFunction(n=>document.querySelector('.round').textContent.includes(String(n).padStart(2,'0')),i+1);
      await capture();
      await page.getByRole('button',{name:'Skip',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Practice complete.'}).waitFor();
    assert.equal(visited.size,14);
    assert.ok((await page.locator('.completion-card').innerText()).includes('13 skipped'));
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    assert.ok((await page.locator('.stats-grid').innerText()).includes('14/14'));
    await page.getByRole('button',{name:'Close statistics'}).click();
    await page.getByRole('button',{name:'Start again'}).click();
    await settings.click();
    await page.getByLabel('Clues',{exact:true}).selectOption('map');
    await page.getByLabel('Practice mode',{exact:true}).selectOption('adaptive');
    await page.getByRole('button',{name:'Apply settings'}).click();
    await page.locator('.clues-map .world').waitFor();
    assert.equal(await page.locator('.flag').count(),0);
    await page.reload();
    await page.locator('.clues-map .world').waitFor();
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByLabel('Skill',{exact:true}).selectOption('flag-type');
    assert.ok((await page.locator('.stats-grid').innerText()).includes('14/14'));
    await page.getByRole('button',{name:'Close statistics'}).click();
    await page.getByRole('button',{name:'Multiple choice',exact:true}).click();
    assert.equal(await page.locator('.choices button').count(),4);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1);
    assert.equal(overflow,false);
    assert.deepEqual(errors,[]);
    console.log('PASS '+name+' feature flow');
    await context.close();
  }finally{await browser.close();}
}
