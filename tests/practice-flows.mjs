import {openPractice} from './open-practice.mjs';
import {selectSetting} from './settings-controls.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base=process.env.QA_URL||'http://127.0.0.1:4173';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
const byId=new Map(countries.map(c=>[c.id,c]));
const snapshot=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('flags-app-v2')).session);
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function round(page,n){
  await page.waitForFunction(n=>JSON.parse(localStorage.getItem('flags-app-v2'))?.session.roundNumber===n,n);
  return snapshot(page);
}
export async function testPracticeFlows(browser,name){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const page=await context.newPage(), errors=[];
    // Keep natural elapsed time except after a verified correct answer.
    await page.clock.install();
    const started=performance.now();
    page.on('pageerror',e=>errors.push(e.message));
    await openPractice(page,base);
    await button(page,'Daily practice · 10 countries').click();
    const played=[];
    for(let n=1;n<=10;n++){
      const s=await round(page,n);
      played.push([s.target,s.choices]);
      if(n===4){
        await page.locator('#country-name').fill('unfinished');
        await button(page,'Pause daily practice').click();
        await page.reload();
        await button(page,'Continue daily practice · 3/10').click();
        assert.equal((await snapshot(page)).target,s.target);
        assert.equal(await page.locator('#country-name').inputValue(),'unfinished');
      }
      if(n<=3){await button(page,'Skip').click();}
      else{
        await page.locator('#country-name').fill(byId.get(s.target).name);
        await button(page,'Check answer').click();
        if(n>4){
          // The first correct answer remains at real speed. Wait for the
          // committed outcome (or already completed transition) before
          // advancing the other feedback intervals.
          await page.waitForFunction(({n,target})=>{
            const s=JSON.parse(localStorage.getItem('flags-app-v2'))?.session;
            return (s?.roundNumber===n&&s.target===target&&s.outcome==='correct')||s?.roundNumber===n+1||s?.completed===true;
          },{n,target:s.target});
          await page.clock.fastForward(1000);
        }
      }
    }
    await page.getByRole('heading',{name:'Daily practice complete',exact:true}).waitFor();
    console.log(name+' daily game and resume: '+Math.round(performance.now()-started)+'ms');
    await button(page,'Challenge someone').click();
    const link=await page.getByLabel('Challenge link').inputValue();
    assert.ok((await page.locator('.challenge-score').innerText()).includes('7/10'));
    // The exported challenge is self-contained. Its replay uses an independent
    // browser context, so it can run alongside the original player's retry flow.
    const replay=async()=>{
      const friend=await browser.newContext({viewport:{width:1280,height:800}});
      try{
        const other=await friend.newPage();
        other.on('pageerror',e=>errors.push(e.message));
        await other.goto(link);
        await button(other,'Play challenge').click();
        for(let i=0;i<10;i++){
          if(i===2)await other.reload();
          const s=await round(other,i+1);
          assert.deepEqual([s.target,s.choices],played[i]);
          await button(other,'Skip').click();
        }
        await other.getByRole('heading',{name:'Challenge results'}).waitFor();
        await other.getByText('Your challenger scored 7/10',{exact:false}).waitFor();
        await button(other,'Challenge someone').click();
        assert.equal(await other.locator('.challenge-score strong').innerText(),'0/10');
      }finally{await friend.close();}
    };
    const original=async()=>{
    await button(page,'Return to game').click();
    await button(page,'Retry these 3 countries').click();
    for(let i=0;i<3;i++){
      if(i===1)await page.reload();
      const s=await round(page,i+1);
      assert.deepEqual([s.target,s.choices],played[i]);
      await button(page,'Skip').click();
    }
    await page.getByRole('heading',{name:'Retry results'}).waitFor();
    assert.ok((await page.locator('.completion-card').innerText()).includes('3 of 3'));

    };
    const results=await Promise.allSettled([original(),replay()]);
    for(const result of results)if(result.status==='rejected')throw result.reason;
    assert.deepEqual(errors,[]);
    console.log('PASS '+name+' daily resume, exact retries and scored challenge replay');
    await context.close();
}

 // Independent location practice uses its own context and real UI navigation.
export async function testRegionalMap(browser,name){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await openPractice(page,base);
    await button(page,'New game').click();
    await selectSetting(page,'Question type','locate');
    await selectSetting(page,'Region','Europe');
    await button(page,'Start game').click();
    const target=(await snapshot(page)).target;
    const wrong=target==='va'?'mc':'va';
    await page.locator('.map-loading').waitFor({state:'hidden'});
    const group=page.locator('[data-group~="'+wrong+'"]');
    if(await group.count()){
      await group.locator('circle[fill="transparent"]').tap();
      await group.waitFor({state:'detached'});
      await button(page,'Show all Europe').click();
      await group.waitFor();
      await group.locator('circle[fill="transparent"]').tap();
      await group.waitFor({state:'detached'});
    }
    const pin=page.locator('[data-location="'+wrong+'"] circle[fill="transparent"]');
    await pin.waitFor();
    assert.ok((await pin.boundingBox()).width>=43);
    await pin.tap();
    await page.getByText('Incorrect location',{exact:true}).waitFor();
    await page.getByText('Your selection · '+byId.get(wrong).name,{exact:true}).waitFor();
    await page.reload();
    await page.getByText('Correct location · '+byId.get(target).name,{exact:true}).waitFor();
    await button(page,'Zoom into region').click();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await button(page,'Next country').click();
    await round(page,2);
    await button(page,'Statistics').click();
    await button(page,'Review').click();
    await page.getByText('Compare with '+byId.get(wrong).name,{exact:true}).click();
    await page.getByRole('img',{name:'Locations of '+byId.get(target).name+' and '+byId.get(wrong).name}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS '+name+' regional map interaction');
  }finally{await context.close();}
}
