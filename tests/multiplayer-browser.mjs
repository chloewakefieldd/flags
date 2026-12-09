import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {launchQaBrowser} from './qa-browser.mjs';
const base='http://127.0.0.1:5173';
const engine=process.env.QA_BROWSER==='webkit'?webkit:chromium;
const {browser,close}=await launchQaBrowser(engine,{headless:true});
await mkdir('multiplayer-screenshots',{recursive:true});
const contexts=[];
try{
  const makePage=async(viewport,mobile=false)=>{
    const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
    contexts.push(context);const page=await context.newPage();page.setDefaultTimeout(20000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};
  };
  const desktop=await makePage({width:1440,height:900});
  const mobile=await makePage({width:390,height:844},true);
  const host=desktop.page,guest=mobile.page;
  async function open(page,name){
    await page.goto(base);
    await page.getByRole('tab',{name:'Quiz with Friends',exact:true}).click();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByLabel('Display name').fill(name);
  }
  async function capture(page,label){
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    assert.equal(overflow,false,label+' has horizontal overflow');
    await page.screenshot({path:'multiplayer-screenshots/'+engine.name()+'-'+label+'.png',fullPage:true});
  }
  await Promise.all([open(host,'Host'),open(guest,'Guest')]);
  await host.getByRole('button',{name:'Create room'}).click();
  const code=await host.locator('.friends-room-code strong').innerText();
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  await guest.getByLabel('Room code').fill(code);
  await guest.getByRole('button',{name:'Join room'}).click();
  await guest.getByText('2 / 32',{exact:true}).waitFor();
  await host.getByLabel('Question style').selectOption('flag');
  await host.getByLabel('Questions',{exact:true}).selectOption('10');
  await host.getByLabel('Time per question').selectOption('20');
  await guest.waitForFunction(()=>[...document.querySelectorAll('.friends-settings select')].map(s=>s.value).join(',')==='flag,World,choice,random,exact,10,20');
  assert.ok(await guest.getByLabel('Question style').isDisabled());
  await Promise.all([capture(host,'desktop-lobby'),capture(guest,'mobile-lobby')]);
  await host.getByRole('button',{name:'Start game',exact:true}).click();
  for(let i=1;i<=10;i++){
    const label='Question '+i+' / 10';
    await Promise.all([host.getByText(label,{exact:true}).waitFor(),guest.getByText(label,{exact:true}).waitFor()]);
    await Promise.all([host.locator('.friends-question .flag[data-fitted=true]').waitFor(),guest.locator('.friends-question .flag[data-fitted=true]').waitFor()]);
    assert.equal(await host.locator('.friends-question .flag').getAttribute('src'),await guest.locator('.friends-question .flag').getAttribute('src'));
    assert.equal(await host.locator('.friends-results').count(),0);
    if(i===1){
      await Promise.all([capture(host,'desktop-question'),capture(guest,'mobile-question')]);
      await host.keyboard.press('a');
      await host.getByText('Answer locked. Waiting for other players…',{exact:true}).waitFor();
      assert.ok(await host.locator('.friends-question .choices button').first().isDisabled());
      await guest.reload();
      await guest.locator('.friends-question').waitFor();
    }else await host.getByRole('button',{name:'Skip',exact:true}).click();
    await guest.getByRole('button',{name:'Skip',exact:true}).click();
  }
  await Promise.all([host.getByRole('heading',{name:'Game complete!'}).waitFor(),guest.getByRole('heading',{name:'Game complete!'}).waitFor()]);
  assert.equal(await host.locator('.friends-review li').count(),10);
  assert.equal(await guest.locator('.friends-review li').count(),10);
  assert.equal(await host.locator('.friends-results tbody tr').count(),2);
  await Promise.all([capture(host,'desktop-results'),capture(guest,'mobile-results')]);
  await host.getByRole('button',{name:'Return to lobby'}).click();
  await host.locator('.friends-lobby').waitFor();
  assert.ok(await guest.locator('.friends-results').isVisible());
  await guest.getByRole('button',{name:'Return to lobby'}).click();
  await host.waitForFunction(()=>!document.querySelector('.friends-lobby .submit').disabled);
  assert.equal(await host.locator('.friends-room-code strong').innerText(),code);
  await host.getByRole('button',{name:'Leave room'}).click();
  await guest.getByRole('button',{name:'Leave room'}).click();
  assert.deepEqual([...desktop.errors,...mobile.errors],[]);
  console.log(engine.name()+' desktop and mobile multiplayer flow passed');
}finally{
  for(const context of contexts)await context.close();
  await close();
}
