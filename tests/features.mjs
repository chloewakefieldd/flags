import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const base=process.env.QA_URL||'http://127.0.0.1:4173';
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]].filter(([name])=>!process.env.QA_BROWSER||name.toLowerCase()===process.env.QA_BROWSER)){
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
    const dialog=page.getByRole('dialog',{name:'Practice settings'});
    const fits=await dialog.evaluate(node=>node.scrollHeight<=node.clientHeight+1);
    assert.ok(fits,'settings fit without scrolling on mobile');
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
    const initialFlag=await page.locator('.flag').getAttribute('src');
    await page.locator('#country-name').fill('unfinished answer');
    await page.getByRole('button',{name:'Reveal letter',exact:true}).click();
    await page.reload();
    assert.equal(await page.locator('.flag').getAttribute('src'),initialFlag);
    assert.equal(await page.locator('#country-name').inputValue(),'unfinished answer');
    assert.ok(await page.locator('.hint-spelling').isVisible());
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
    await page.getByRole('button',{name:'Country explorer',exact:true}).click();
    await page.getByRole('textbox',{name:'Search countries'}).fill('Ghana');
    await page.getByRole('button',{name:/Ghana/}).click();
    assert.ok(await page.getByRole('heading',{name:'Ghana'}).isVisible());
    await page.getByRole('button',{name:'Close country explorer'}).click();
    await settings.click();
    await page.getByLabel('Practice mode',{exact:true}).selectOption('exam');
    await page.getByRole('button',{name:'Apply settings'}).click();
    assert.equal(await page.getByRole('button',{name:'Reveal answer',exact:true}).count(),0);
    assert.ok(await page.getByRole('button',{name:'Country explorer',exact:true}).isDisabled());
    for(let i=0;i<14;i++){
      await page.waitForFunction(n=>document.querySelector('.round').textContent.includes(String(n).padStart(2,'0')),i+1);
      await page.getByRole('button',{name:'Skip',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Exam results'}).waitFor();
    assert.equal(await page.locator('.exam-score').innerText(),'0%');
    await settings.click();
    await page.getByLabel('Clues',{exact:true}).selectOption('outline');
    await page.getByLabel('Practice mode',{exact:true}).selectOption('random');
    await page.getByLabel('Session length',{exact:true}).selectOption('10');
    await page.getByRole('button',{name:'Apply settings'}).click();
    await page.waitForFunction(()=>document.querySelector('.outline-picture svg')?.style.visibility==='visible');
    assert.equal(await page.locator('.flag,.world').count(),0);
    await settings.click();
    await page.getByLabel('Clues',{exact:true}).selectOption('reverse');
    await page.getByRole('button',{name:'Apply settings'}).click();
    assert.equal(await page.locator('.choice-flag').count(),4);
    const correctId=await page.evaluate(()=>JSON.parse(localStorage.getItem('flags-app-v2')).session.target);
    await page.locator('.flag-choices button').filter({has:page.locator('img[src="/flags/'+correctId+'.svg"]')}).click();
    await page.waitForFunction(()=>document.querySelector('.round').textContent.includes('02'));
    assert.equal(await page.locator('.choice-flag').count(),4);
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    const backup=await page.evaluate(()=>JSON.stringify({format:'flags-progress',version:1,stats:JSON.parse(localStorage.getItem('flags-app-v2')).stats}));
    await page.getByLabel('Import progress file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await page.getByText('Unrecognised progress file.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Replace progress',exact:true}).count(),0);
    await page.getByLabel('Import progress file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});
    await page.getByRole('button',{name:'Replace progress',exact:true}).click();
    await page.getByText('Progress imported.').waitFor();
    await page.getByRole('button',{name:'Close statistics'}).click();
    for(let i=2;i<=10;i++){
      await page.waitForFunction(n=>document.querySelector('.round').textContent.includes(String(n).padStart(2,'0')),i);
      await page.getByRole('button',{name:'Skip',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Practice complete.'}).waitFor();
    assert.ok((await page.locator('.completion-card').innerText()).includes('10 of 10 countries attempted'));
    assert.deepEqual(errors,[]);
    console.log('PASS '+name+' feature flow');
    await context.close();
  }finally{await browser.close();}
}
