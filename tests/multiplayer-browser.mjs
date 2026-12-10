import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
import {chromium,webkit} from 'playwright';
import {launchQaBrowser} from './qa-browser.mjs';
const base='http://127.0.0.1:5173';
const controlled=process.env.QA_CONTROLLED_COUNTDOWNS==='1';
const suite=process.env.QA_MULTIPLAYER_SUITE??'all';
assert.ok(['all','journey','modes'].includes(suite),'Unknown multiplayer suite: '+suite);
const engine=process.env.QA_BROWSER==='webkit'?webkit:chromium;
const started=performance.now();
const timing=label=>console.log(engine.name()+' '+suite+' '+label+': '+Math.round(performance.now()-started)+'ms');
const {browser,close}=await launchQaBrowser(engine,{headless:true});
await mkdir('multiplayer-screenshots',{recursive:true});
const contexts=[];
try{
  const makePage=async(viewport,mobile=false)=>{
    const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
    contexts.push(context);const page=await context.newPage();page.setDefaultTimeout(20000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));return {page,errors};
  };
  const [desktop,mobile]=await Promise.all([makePage({width:1440,height:900}),makePage({width:390,height:844},true)]);
  timing('contexts ready');
  const host=desktop.page,guest=mobile.page;
  async function open(page,name){
    await page.goto(base);
    await page.getByRole('tab',{name:'Quiz with Friends',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'New game'});
    await dialog.getByLabel('Display name').fill(name);
    assert.ok(await dialog.getByRole('button',{name:'Create room',exact:true}).isEnabled());
    assert.equal(await page.locator('.friends-content').count(),0,'room setup does not navigate to an intermediate screen');
  }
  async function capture(page,label){
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
    assert.equal(overflow,false,label+' has horizontal overflow');
    await page.screenshot({path:'multiplayer-screenshots/'+engine.name()+'-'+label+'.png',fullPage:true});
  }
  // Done must never submit the outer New Game form when React swaps
  // the footer action back to Create/Join room in the same click.
  async function finishAvatar(page,keyboard=false){
    await page.evaluate(()=>{
      window.__qaAvatarSubmissions=0;
      document.querySelector('.settings-dialog[open] form').addEventListener('submit',()=>window.__qaAvatarSubmissions++);
    });
    const done=page.getByRole('button',{name:'Done',exact:true});
    assert.equal(await done.getAttribute('type'),'button');
    if(keyboard){await done.focus();await done.press('Enter');}
    else await done.click();
    const dialog=page.getByRole('dialog',{name:'New game'});
    assert.ok(await dialog.isVisible(),'Done keeps New Game open');
    assert.equal(await page.evaluate(()=>window.__qaAvatarSubmissions),0,'Done does not submit the room form');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('flags-multiplayer-session')),null,'Done does not enter a room');
    assert.equal(await page.locator('.friends-avatar-customise').count(),0,'Done returns to room entry');
  }
  let code;
  async function observeCountdown(index){
    await Promise.all([host,guest].map(async page=>{
      const countdown=page.locator('.friends-countdown');
      await countdown.waitFor();
      await countdown.getByText('Question '+(index+1)+' / 10',{exact:true}).waitFor();
      assert.equal(await page.locator('.friends-question').count(),0,'question remains hidden during countdown');
    }));
  }
  async function advanceCountdown(index){
    if(!controlled)return;
    await observeCountdown(index);
    const response=await fetch('http://127.0.0.1:8787/__qa/countdown/'+code+'/'+index,{method:'POST',signal:AbortSignal.timeout(5000)});
    assert.equal(response.status,200,'advance the expected countdown only');
    const result=await response.json();
    assert.equal(result.phase,'question');
    assert.equal(result.index,index);
    assert.equal(result.startedAt,result.deadline,'question begins at the original countdown deadline');
  }
  if(suite!=='modes'){
  await open(host,'Host');
  const createTab=host.getByRole('tab',{name:'Create room',exact:true}),joinTab=host.getByRole('tab',{name:'Join room',exact:true});
  assert.equal(await createTab.getAttribute('aria-selected'),'true');
  assert.equal(await host.locator('.friends-entry-panel > .friends-note').count(),0);
  assert.equal(await host.getByLabel('Room code').count(),0);
  assert.equal(await host.getByRole('button',{name:'Join room',exact:true}).count(),0);
  const entryGeometry=(page=host)=>page.locator('.friends-entry-embedded').evaluate(el=>{
    const box=node=>node.getBoundingClientRect();
    const panel=box(el.querySelector('.friends-entry-panel')),fields=box(el.querySelector('.friends-entry-fields'));
    const profile=box(el.querySelector('.friends-profile'));
    const avatar=box(el.querySelector('.friends-profile-avatar>.friends-avatar')),name=box(el.querySelector('.friends-name-label input'));
    const button=box(el.querySelector('.friends-avatar-toggle')),dialog=box(el.closest('dialog'));
    const code=el.querySelector('.friends-code-field'),codeBox=code&&box(code);
    return {height:dialog.height,top:dialog.top,profileWidth:profile.width,avatarWidth:avatar.width,buttonWidth:button.width,
      avatarX:avatar.left,avatarY:avatar.top,nameX:name.left,nameY:name.top,nameWidth:name.width,
      buttonBelow:button.top>=avatar.bottom,alignment:Math.abs((avatar.top+avatar.bottom-name.top-name.bottom)/2),
      horizontal:Math.abs((panel.left+panel.right-fields.left-fields.right)/2),
      vertical:Math.abs((panel.top+panel.bottom-fields.top-fields.bottom)/2),
      codeAlignment:codeBox?Math.max(Math.abs(codeBox.left-name.left),Math.abs(codeBox.right-name.right)):null,
      codeGap:codeBox?codeBox.top-name.bottom:null};
  });
  const createGeometry=await entryGeometry();
  assert.ok(createGeometry.profileWidth<=441&&createGeometry.avatarWidth===88&&Math.abs(createGeometry.buttonWidth-createGeometry.avatarWidth)<1&&createGeometry.buttonBelow&&createGeometry.alignment<2&&createGeometry.horizontal<2&&createGeometry.vertical<2,'centred compact profile: '+JSON.stringify(createGeometry));
  await capture(host,'create-room-tab');
  await createTab.focus();await host.keyboard.press('ArrowRight');
  const joinGeometry=await entryGeometry();
  for(const key of ['height','top','avatarX','avatarY','nameX','nameY','nameWidth']){
    assert.ok(Math.abs(createGeometry[key]-joinGeometry[key])<2,'room tabs preserve '+key+': '+JSON.stringify({createGeometry,joinGeometry}));
  }
  assert.ok(joinGeometry.horizontal<2&&joinGeometry.vertical<2&&joinGeometry.alignment<2&&joinGeometry.codeAlignment<2&&Math.abs(joinGeometry.codeGap-24)<2,'room code aligns beneath display name: '+JSON.stringify(joinGeometry));
  assert.equal(await joinTab.getAttribute('aria-selected'),'true');
  assert.ok(await host.getByRole('button',{name:'Join room',exact:true}).isDisabled());
  assert.equal(await host.locator('.friends-code-slot[data-filled=false]').count(),6);
  assert.equal(await host.locator('.friends-code-slot').allTextContents().then(slots=>slots.join('')),'');
  const slot=host.locator('.friends-code-slot').first();
  const style=()=>slot.evaluate(el=>({border:getComputedStyle(el).borderTopWidth,background:getComputedStyle(el).backgroundColor,line:getComputedStyle(el,'::after').height,opacity:getComputedStyle(el,'::after').opacity}));
  assert.deepEqual(await style(),{border:'0px',background:'rgba(0, 0, 0, 0)',line:'2px',opacity:'0.75'});
  await host.getByLabel('Room code').focus();
  assert.equal((await style()).line,'3px');
  assert.equal((await style()).opacity,'1');
  await host.getByLabel('Display name').focus();
  assert.equal((await style()).line,'2px');
  const codeSpacing=await host.locator('.friends-code-field').evaluate(el=>{
    const field=el.getBoundingClientRect(),label=el.closest('label').getBoundingClientRect(),button=el.closest('form').querySelector('.settings-footer .submit').getBoundingClientRect(),input=el.querySelector('input').getBoundingClientRect();
    return {height:field.height,width:field.width,labelGap:field.top-label.top,buttonGap:button.top-field.bottom,inputHeight:input.height,underline:parseFloat(getComputedStyle(el.querySelector('.friends-code-slot'),'::after').width)};
  });
  assert.ok(codeSpacing.height>=44&&codeSpacing.height<=46&&codeSpacing.width<=321&&codeSpacing.underline>=40&&codeSpacing.inputHeight>=44&&codeSpacing.labelGap<=28&&codeSpacing.buttonGap>=16,'room code spacing and touch target: '+JSON.stringify(codeSpacing));
  assert.equal(await host.getByLabel('Display name').getAttribute('placeholder'),'Display name');
  assert.equal(await host.locator('.friends-field-label').count(),0,'no external field captions');
  const guide=host.locator('.friends-code-guide');
  assert.equal(await guide.innerText(),'Room code');
  assert.equal(await guide.getAttribute('aria-hidden'),'true');
  assert.ok(await guide.evaluate(el=>{
    const g=el.getBoundingClientRect(),field=el.parentElement.getBoundingClientRect(),s=getComputedStyle(el);
    return Math.abs((g.left+g.right)-(field.left+field.right))<2&&g.top>=field.top&&g.bottom<=field.bottom&&field.top+field.height/2-(g.top+g.height/2)>=10&&s.pointerEvents==='none'&&Number(s.opacity)<1;
  }),'faded guide is centred inside the room code field');
  await host.getByLabel('Display name').fill('');
  assert.ok(await host.getByRole('button',{name:'Join room',exact:true}).isDisabled());
  await capture(host,'join-room-empty-profile');
  await host.getByLabel('Display name').fill('Host');
  await capture(host,'join-room-empty-code');
  await host.getByLabel('Room code').fill('ab c-234');
  assert.equal(await host.getByLabel('Room code').inputValue(),'ABC234');
  assert.equal(await host.locator('.friends-code-slot').allTextContents().then(slots=>slots.join('')),'ABC234');
  assert.equal(await guide.count(),0,'room code guide disappears once characters are entered');
  await host.getByLabel('Room code').fill('');
  assert.equal(await guide.count(),1,'guide returns when code is cleared');
  await host.getByLabel('Room code').fill('ABC234');
  await host.getByLabel('Display name').focus();
  await capture(host,'join-room-filled-code');
  await host.getByLabel('Room code').press('End');
  await host.getByLabel('Room code').press('Backspace');
  assert.equal(await host.getByLabel('Room code').inputValue(),'ABC23');
  assert.ok(await host.getByRole('button',{name:'Join room',exact:true}).isDisabled());
  await host.getByLabel('Room code').press('4');
  assert.equal(await host.getByLabel('Room code').inputValue(),'ABC234');
  await createTab.click();assert.equal(await host.getByLabel('Room code').count(),0);
  await joinTab.click();assert.equal(await host.getByLabel('Room code').inputValue(),'ABC234');
  assert.equal(await host.getByLabel('Display name').inputValue(),'Host');
  await createTab.click();
  await host.getByRole('button',{name:'Customise avatar'}).click();
  assert.equal(await host.locator('.friends-avatar-customise-preview > .friends-avatar').count(),1);
  assert.equal(await host.getByLabel('Display name').count(),0,'editor replaces the entry fields');
  assert.equal(await host.getByRole('tab',{name:'Create room',exact:true}).count(),0);
  assert.equal(await host.getByRole('button',{name:'Create room',exact:true}).count(),0,'room cannot be created from the avatar editor');
  assert.equal(await host.locator('#friends-avatar-title').evaluate(el=>el===document.activeElement),true,'focus moves into editor');
  await host.getByRole('button',{name:'rose colour'}).click();
  await host.getByRole('button',{name:'Wink',exact:true}).click();
  await host.getByRole('button',{name:'Glasses',exact:true}).click();
  await capture(host,'avatar-editor-expanded');
  await finishAvatar(host);
  assert.equal(await host.getByLabel('Display name').inputValue(),'Host');
  assert.equal(await createTab.getAttribute('aria-selected'),'true');
  assert.equal(await host.locator('.friends-profile-avatar > .friends-avatar').getAttribute('data-avatar'),'rose.wink.smile.glasses');
  await joinTab.click();assert.equal(await host.getByLabel('Room code').inputValue(),'ABC234');
  await createTab.click();
  await capture(host,'avatar-editor');
  await host.getByRole('button',{name:'Create room'}).click();
  code=await host.locator('.friends-room-code strong').innerText();
  assert.equal(await host.locator('.settings-dialog[open]').count(),0,'creation opens the lobby directly');
  assert.ok(await host.getByRole('button',{name:'Start game',exact:true}).isDisabled());
  assert.match(await host.locator('.friends-recap-primary').innerText(),/World · 20 questions · 20s per question/);
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  await guest.goto(base+'/?room='+code);
  await guest.getByRole('dialog',{name:'New game'}).getByLabel('Display name').fill('Guest');
  assert.equal(await guest.getByRole('tab',{name:'Join room',exact:true}).getAttribute('aria-selected'),'true');
  assert.equal(await guest.getByRole('button',{name:'Create room',exact:true}).count(),0);
  assert.equal(await guest.getByRole('button',{name:'Join room'}).getAttribute('class'),'submit');
  const mobileJoin=await entryGeometry(guest);
  assert.ok(mobileJoin.alignment<2&&mobileJoin.codeAlignment<2&&Math.abs(mobileJoin.codeGap-18)<2,'mobile identity and code alignment: '+JSON.stringify(mobileJoin));
  await guest.getByRole('tab',{name:'Create room',exact:true}).click();
  const mobileCreate=await entryGeometry(guest);
  for(const key of ['height','top','avatarX','avatarY','nameX','nameY','nameWidth']){
    assert.ok(Math.abs(mobileCreate[key]-mobileJoin[key])<2,'mobile tab switch preserves '+key);
  }
  await guest.getByRole('tab',{name:'Join room',exact:true}).click();
  assert.equal(await guest.getByLabel('Room code').inputValue(),code,'invitation code survives switching tabs');
  await capture(guest,'join-room-tab');
  await guest.getByRole('button',{name:'Customise avatar'}).click();
  assert.equal(await guest.getByLabel('Room code').count(),0);
  assert.equal(await guest.getByLabel('Display name').count(),0);
  await guest.getByRole('button',{name:'mint colour'}).click();
  assert.equal(await guest.locator('.friends-avatar-customise-preview > .friends-avatar').getAttribute('data-avatar'),'mint.dot.smile');
  assert.ok(await guest.getByRole('button',{name:'Done',exact:true}).isVisible());
  await capture(guest,'mobile-avatar-editor-expanded');
  await finishAvatar(guest);
  assert.equal(await guest.getByLabel('Room code').inputValue(),code);
  assert.equal(await guest.getByLabel('Display name').inputValue(),'Guest');
  assert.equal(await guest.getByRole('tab',{name:'Join room',exact:true}).getAttribute('aria-selected'),'true');
  await guest.getByRole('button',{name:'Join room'}).click();
  await guest.getByText('2 / 32',{exact:true}).waitFor();
  assert.equal(await guest.locator('.settings-dialog[open]').count(),0,'joining opens the lobby directly');
  await host.locator('.friends-players [data-avatar="mint.dot.smile"]').waitFor();
  await guest.locator('.friends-players [data-avatar="rose.wink.smile.glasses"]').waitFor();
  await host.locator('.friends-settings-editor .setting-clue .setting-option[data-value="both"]').click();
  await host.getByRole('tab',{name:'Game length',exact:true}).click();
  await host.locator('.friends-settings-editor .setting-length .setting-option[data-value="10"]').click();
  await host.locator('.friends-settings-editor .setting-seconds .setting-option[data-value="30"]').click();
  await guest.waitForFunction(()=>document.querySelector('[data-setting="clue"]')?.dataset.value==='both'&&document.querySelector('[data-setting="length"]')?.dataset.value==='10'&&document.querySelector('[data-setting="seconds"]')?.dataset.value==='30');
  assert.equal(await guest.locator('.friends-settings-summary .setting-static-selected').count(),6);
  assert.equal(await guest.locator('.friends-settings-summary :is(button,input,select,[tabindex])').count(),0);
  assert.equal(await guest.locator('.friends-settings-summary [data-setting="clue"] .setting-option-copy').innerText(),'Flag and map');
  await host.getByRole('tab',{name:'Question style',exact:true}).click();
  await host.locator('.friends-settings-editor .setting-clue .setting-option[data-value="flag"]').click();
  await guest.locator('.friends-settings-summary [data-setting="clue"][data-value="flag"]').waitFor();
  await host.locator('.friends-settings-editor .setting-clue .setting-option[data-value="both"]').click();
  await guest.locator('.friends-settings-summary [data-setting="clue"][data-value="both"]').waitFor();
  await host.getByRole('tab',{name:'Game length',exact:true}).click();
  assert.equal(await guest.locator('.friends-lobby select,.friends-lobby input,.friends-lobby [role="tab"]').count(),0);
  assert.ok(await host.getByRole('radio',{name:'30 seconds',exact:true}).isChecked());
  await Promise.all([capture(host,'desktop-lobby'),capture(guest,'mobile-lobby')]);
  await guest.setViewportSize({width:390,height:700});
  timing('entry and lobby complete');
  await host.getByRole('button',{name:'Start game',exact:true}).click();
  await observeCountdown(0);
  const countdownRect=await guest.locator('.friends-round').boundingBox();
  // Keep a visible real-time 3-2-1 check in both browser engines, even
  // though the test-only server holds the transition until asked.
  const countdownClock=guest.getByLabel('Seconds until next question');
  if(controlled){
    await countdownClock.filter({hasText:/^3$/}).waitFor();
    await Promise.all([
      capture(guest,'mobile-countdown'),
      (async()=>{
        await countdownClock.filter({hasText:/^2$/}).waitFor();
        await countdownClock.filter({hasText:/^1$/}).waitFor();
      })()
    ]);
  }else await capture(guest,'mobile-countdown');
  let fixedLayout;
  for(let i=1;i<=10;i++){
    await advanceCountdown(i-1);
    const label='Question '+i+' / 10';
    await Promise.all([host.getByText(label,{exact:true}).waitFor(),guest.getByText(label,{exact:true}).waitFor()]);
    await Promise.all([host.locator('.friends-question .flag[data-fitted=true]').waitFor(),guest.locator('.friends-question .flag[data-fitted=true]').waitFor()]);
    const [hostFlag,guestFlag]=await Promise.all([host.locator('.friends-question .flag').getAttribute('src'),guest.locator('.friends-question .flag').getAttribute('src')]);
    assert.equal(hostFlag,guestFlag);
    await Promise.all([host.locator('.friends-question[data-clue-ready=true]').waitFor(),guest.locator('.friends-question[data-clue-ready=true]').waitFor()]);
    await Promise.all([host,guest].map(async page=>{
      const [info,zoom]=await Promise.all([page.locator('.friends-question').getAttribute('data-clue-ready-ms'),page.locator('.friends-question .world').getAttribute('data-zoom')]);
      assert.ok(Number.isFinite(Number(info))&&Number(info)>=0,'local clue readiness measurement');
      assert.ok(Number(zoom)>=1.05,'geographic clue starts framed with context');
    }));
    assert.equal(await host.locator('.friends-results').count(),0);
    assert.match(await host.getByLabel('Time remaining').innerText(),/^\d+s$/);
    const geometry=await guest.evaluate(()=>['.friends-question .map-picture','.friends-question .flag-picture','.friends-question .choices'].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round);}));
    if(!fixedLayout)fixedLayout=geometry;else assert.deepEqual(geometry,fixedLayout,'clues and choices stay fixed across questions');
    if(i===1){
      await host.setViewportSize({width:600,height:900});
      await host.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const narrow=await host.locator('.friends-round').boundingBox();
      const narrowSkip=await host.getByRole('button',{name:'Skip question',exact:true}).boundingBox();
      await capture(host,'narrow-desktop-question');
      assert.ok(narrow.height>=600&&narrowSkip.y+narrowSkip.height<=900,'tall narrow desktop uses available height: '+JSON.stringify({narrow,narrowSkip}));
      await host.setViewportSize({width:1440,height:900});
      // Exercise the worst-case wrapping regardless of the random deck.
      const stress=await guest.evaluate(()=>{
        const el=document.querySelector('.friends-question .choice-name'),old=el.textContent;
        const bounds=()=>['.friends-question .map-picture','.friends-question .flag-picture','.friends-question .choices'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round);});
        const before=bounds();el.textContent='Saint Vincent and the Grenadines';
        const after=bounds(),fits=el.scrollHeight<=el.closest('button').clientHeight;el.textContent=old;return {before,after,fits};
      });
      assert.deepEqual(stress.after,stress.before,'long names do not resize clues');assert.ok(stress.fits,'long name fits its answer button');
      const mobileLayout=await guest.evaluate(()=>({players:document.querySelector('.friends-players-playing').getBoundingClientRect().bottom,question:document.querySelector('.friends-question').getBoundingClientRect().top,answers:document.querySelector('.friends-question .choices').getBoundingClientRect().bottom,height:innerHeight}));
      assert.ok(mobileLayout.players<=mobileLayout.question,'player status above question on mobile');
      assert.ok(mobileLayout.answers<=mobileLayout.height,'answer choices fit in the mobile viewport');
      const roundRect=await guest.locator('.friends-round').boundingBox();
      assert.ok(await guest.locator('.friends-playing-layout').evaluate(el=>getComputedStyle(el).getPropertyValue('--round-height').includes('svh')),'stable mobile viewport units');
      assert.ok(Math.abs(roundRect.height-countdownRect.height)<=1,'round height remains stable');
      assert.ok(Math.abs(roundRect.y-countdownRect.y)<=1,'round position remains stable');
      const skipRect=await guest.getByRole('button',{name:'Skip question',exact:true}).boundingBox();
      assert.ok(skipRect.y+skipRect.height<=mobileLayout.height,'skip fits in compact mobile viewport');
      assert.equal(await guest.locator('.friends-player-progress progress').count(),0);
      await Promise.all([capture(host,'desktop-question'),capture(guest,'mobile-question')]);
      const flagId=(await host.locator('.friends-question .flag').getAttribute('src')).split('/').at(-1).split('.')[0];
      const correctName=countries.find(c=>c.id===flagId).name;
      const labels=await host.locator('.friends-question .choice-name').allTextContents();
      await host.keyboard.press('abcd'[labels.findIndex(name=>name!==correctName)]);
      await host.getByText('Waiting for other players…',{exact:true}).waitFor();
      assert.ok(await host.locator('.friends-question .choices button').first().isDisabled());
      assert.equal(await host.locator('.friends-question .choices button[data-picked=true] .friends-choice-tick svg').count(),1);
      await guest.reload();
      await guest.locator('.friends-question').waitFor();
      await guest.getByRole('button',{name:'Skip question',exact:true}).click();
    }else{
      // Independent players may submit at the same time. The first round
      // above still explicitly verifies the waiting/locked-answer state.
      await Promise.all([host,guest].map(page=>page.getByRole('button',{name:'Skip question',exact:true}).click()));
    }
    timing('question '+i+' submitted');
  }
  await Promise.all([host.getByRole('heading',{name:'Game complete!'}).waitFor(),guest.getByRole('heading',{name:'Game complete!'}).waitFor()]);
  timing('complete game results received');
  const reviews=await Promise.all([host,guest].map(page=>page.locator('.friends-review li').count()));
  assert.deepEqual(reviews,[10,10]);
  await host.setViewportSize({width:600,height:900});
  assert.ok(await host.locator('.friends-review-row').evaluateAll(rows=>rows.every(row=>{
    const flag=row.querySelector('.friends-review-flag').getBoundingClientRect(),image=row.querySelector('.friends-review-flag img').getBoundingClientRect(),name=row.querySelector('.friends-review-answer').getBoundingClientRect();
    return image.right<=flag.right+1&&flag.right+4<=name.left;
  })),'review flags remain separated from country names');
  await capture(host,'narrow-desktop-results');
  await host.setViewportSize({width:1440,height:900});
  assert.equal(await host.locator('.friends-results tbody tr').count(),2);
  assert.deepEqual(await host.locator('.friends-results th').allTextContents(),['Rank','Player','Correct']);
  assert.equal(await host.locator('.friends-review .friends-incorrect').count(),1);
  await host.getByRole('button',{name:'Incorrect',exact:true}).click();
  assert.equal(await host.locator('.friends-review li').count(),1);
  await host.getByRole('button',{name:/^Compare answers:/}).click();
  assert.equal(await host.locator('.friends-comparison-grid img').count(),2);
  await host.getByRole('button',{name:/^Hide comparison:/}).click();
  await host.getByRole('button',{name:'Unanswered',exact:true}).click();
  assert.equal(await host.locator('.friends-review li').count(),9);
  await host.getByRole('button',{name:'Correct',exact:true}).click();
  assert.equal(await host.locator('.friends-review li').count(),0);
  await host.getByRole('button',{name:'All',exact:true}).click();
  await Promise.all([capture(host,'desktop-results'),capture(guest,'mobile-results')]);
  await guest.setViewportSize({width:320,height:700});
  assert.equal(await guest.locator('.friends-position').getAttribute('data-joint'),'true');
  assert.ok(await guest.locator('.friends-position').evaluate(el=>{
    const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();
    return r.left>=p.left-1&&r.right<=p.right+1&&el.scrollWidth<=el.clientWidth+1;
  }),'joint finishing position fits a narrow viewport');
  await capture(guest,'mobile-narrow-joint-results');
  await guest.setViewportSize({width:390,height:700});
  await host.getByRole('button',{name:'Return to lobby'}).click();
  await host.locator('.friends-lobby').waitFor();
  assert.ok(await guest.locator('.friends-results').isVisible());
  await guest.getByRole('button',{name:'Return to lobby'}).click();
  await host.waitForFunction(()=>!document.querySelector('.friends-lobby .submit').disabled);
  assert.equal(await host.locator('.friends-room-code strong').innerText(),code);
  timing('results and return complete');
  }else{
    // Independent real room for the mode/recovery suite. Match the original
    // settings and viewport rather than depending on another suite's state.
    await open(host,'Host');
    await host.getByRole('button',{name:'Create room',exact:true}).click();
    code=await host.locator('.friends-room-code strong').innerText();
    await guest.goto(base+'/?room='+code);
    await guest.getByLabel('Display name').fill('Guest');
    await guest.getByRole('button',{name:'Customise avatar'}).click();
    await guest.getByRole('button',{name:'mint colour'}).click();
    await finishAvatar(guest,true);
    await guest.getByRole('button',{name:'Join room',exact:true}).click();
    await guest.getByText('2 / 32',{exact:true}).waitFor();
    await host.locator('.friends-players [data-avatar="mint.dot.smile"]').waitFor();
    await host.getByRole('tab',{name:'Game length',exact:true}).click();
    await host.locator('.friends-settings-editor .setting-length .setting-option[data-value="10"]').click();
    await host.locator('.friends-settings-editor .setting-seconds .setting-option[data-value="30"]').click();
    await guest.waitForFunction(()=>document.querySelector('[data-setting="length"]')?.dataset.value==='10'&&document.querySelector('[data-setting="seconds"]')?.dataset.value==='30');
    await guest.setViewportSize({width:390,height:700});
  }
  if(suite!=='journey'){
  // Exercise actual live question styles, not just the flag+map default.
  for(const clue of ['map','flag','reverse','locate','mixed']){
    if(clue==='locate'){
      await host.getByRole('tab',{name:'Region',exact:true}).click();
      await host.locator('.friends-settings-editor .setting-region .setting-option[data-value="Europe"]').click();
      await guest.locator('.friends-settings-summary [data-setting="region"][data-value="Europe"]').waitFor();
    }
    await host.getByRole('tab',{name:'Question style',exact:true}).click();
    await host.locator('.friends-settings-editor .setting-clue .setting-option[data-value="'+clue+'"]').click();
    await guest.locator('.friends-settings-summary [data-setting="clue"][data-value="'+clue+'"]').waitFor();
    await host.getByRole('button',{name:'Start game',exact:true}).click();
    await Promise.all([host.locator('.friends-countdown').waitFor(),guest.locator('.friends-countdown').waitFor()]);
    for(const page of [host,guest])assert.equal(await page.locator('.friends-notice').count(),0,'no lobby notification in countdown');
    await advanceCountdown(0);
    await Promise.all([host.locator('.friends-question').waitFor(),guest.locator('.friends-question').waitFor()]);
    await Promise.all([[host,'desktop'],[guest,'mobile']].map(async([page,label])=>{
      const actual=await page.locator('.friends-question').getAttribute('data-clue');
      if(actual==='map'){
        const geometry=await page.evaluate(()=>{const map=document.querySelector('.friends-question .map-picture').getBoundingClientRect(),slot=document.querySelector('.friends-question .clues').getBoundingClientRect();return {w:map.width,h:map.height,sw:slot.width,sh:slot.height};});
        assert.ok(geometry.w>=Math.min(geometry.sw*.8,(geometry.sh-50)*1.8),JSON.stringify(geometry));
        assert.ok(geometry.h>=85,'map-only clue is not a thumbnail');
      }
      if(actual==='flag'){
        await page.locator('.friends-question .flag[data-fitted=true]').waitFor();
        const box=await page.locator('.friends-question .flag-picture').boundingBox();assert.ok(box.height>=90,'flag has a meaningful slot');
      }
      assert.equal(await page.locator('.friends-notice').count(),0,'no lobby notification in active game');
      if(actual==='reverse'){
        const flags=page.locator('.friends-question .flag-choices .choice-flag');
        assert.equal(await flags.count(),4);
        await page.locator('.friends-question[data-clue-ready=true]').waitFor();
        const fitted=await flags.evaluateAll(images=>images.map(img=>{
          const r=img.getBoundingClientRect(),slot=img.parentElement.getBoundingClientRect(),tile=img.closest('button').getBoundingClientRect();
          const scale=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight);
          return {fits:img.naturalWidth>0&&img.naturalHeight>0&&Number.isFinite(scale)&&scale>0&&getComputedStyle(img).objectFit==='contain'&&r.left>=slot.left-1&&r.right<=slot.right+1&&r.top>=tile.top-1&&r.bottom<=tile.bottom+1&&r.height<=slot.height+1,visibleHeight:img.naturalHeight*scale,visibleWidth:img.naturalWidth*scale};
        }));
        assert.ok(fitted.every(f=>f.fits&&f.visibleHeight>=20&&f.visibleWidth>=20),'every flag is fully contained and meaningfully sized: '+JSON.stringify(fitted));
      }
      if(actual==='locate'&&label==='mobile'&&clue==='locate'){
        const group=page.locator('.regional-map-compact [data-group]').first();
        await group.waitFor();
        const reset=page.getByRole('button',{name:'Show all Europe'});
        assert.ok(await reset.isDisabled());
        await group.click();
        assert.ok(await reset.isEnabled(),'cluster tap magnifies the map');
        assert.ok(await page.getByRole('button',{name:'Skip question',exact:true}).isEnabled(),'cluster tap does not submit');
        await capture(page,'mobile-europe-cluster-zoomed');
        await reset.click();
        assert.ok(await reset.isDisabled(),'reset restores original extent');
      }
      const skip=await page.getByRole('button',{name:'Skip question',exact:true}).boundingBox();
      assert.ok(skip.y+skip.height<=await page.evaluate(()=>innerHeight),'skip fits in '+actual);
      await capture(page,label+'-'+clue);
    }));
    await host.getByRole('button',{name:'Abandon game',exact:true}).click();
    await host.getByRole('dialog',{name:'Abandon game?'}).getByRole('button',{name:'Abandon game',exact:true}).click();
    await Promise.all([host.locator('.friends-lobby').waitFor(),guest.locator('.friends-lobby').waitFor()]);
    timing(clue+' mode complete');
  }
  await host.getByRole('tab',{name:'Question style',exact:true}).click();
  await host.locator('.friends-settings-editor .setting-clue .setting-option[data-value="flag"]').click();
  await host.getByRole('tab',{name:'Answers',exact:true}).click();
  await host.locator('.friends-settings-editor .setting-mode .setting-option[data-value="type"]').click();
  await guest.locator('.friends-settings-summary [data-setting="mode"][data-value="type"]').waitFor();
  await host.getByRole('button',{name:'Start game',exact:true}).click();
  await advanceCountdown(0);
  await guest.getByLabel('Country name').waitFor();
  // Another tab in the host's browser attempts to join a live game.
  // The room rules stay the same; the rejected form and profile must survive.
  const other=await host.context().newPage();
  await other.goto(base+'/?room='+code);
  await other.getByLabel('Display name').fill('Another tab');
  await other.getByRole('button',{name:'Join room',exact:true}).click();
  await other.getByRole('alert').waitFor();
  assert.equal(await other.getByRole('tab',{name:'Join room',exact:true}).getAttribute('aria-selected'),'true');
  assert.equal(await other.getByLabel('Room code').inputValue(),code);
  assert.equal(await other.getByLabel('Display name').inputValue(),'Another tab');
  await capture(other,'recoverable-join-error');
  await other.getByRole('tab',{name:'Create room',exact:true}).click();
  assert.equal(await other.locator('.friends-entry-error').count(),0);
  await other.close();
  await guest.getByLabel('Country name').fill('A guess');
  await guest.getByRole('button',{name:'Submit',exact:true}).click();
  await guest.getByText('Waiting for other players…',{exact:true}).waitFor();
  await guest.reload();
  await guest.getByLabel('Country name').waitFor();
  assert.equal(await guest.getByLabel('Country name').inputValue(),'A guess');
  assert.ok(await guest.getByLabel('Country name').isDisabled());
  await host.getByRole('button',{name:'Abandon game',exact:true}).click();
  await host.getByRole('dialog',{name:'Abandon game?'}).getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(await host.locator('.friends-confirm-dialog[open]').count(),0);
  await host.getByRole('button',{name:'Abandon game',exact:true}).click();
  await host.getByRole('dialog',{name:'Abandon game?'}).getByRole('button',{name:'Abandon game',exact:true}).click();
  await Promise.all([host.locator('.friends-lobby').waitFor(),guest.locator('.friends-lobby').waitFor()]);
  await host.getByRole('button',{name:'Leave room'}).click();
  assert.equal(await host.getByLabel('Display name').inputValue(),'Host');
  await guest.getByText('You’re now the host.',{exact:true}).waitFor();
  await guest.getByRole('button',{name:'Leave room'}).click();
  assert.equal(await guest.locator('.friends-profile [data-avatar]').getAttribute('data-avatar'),'mint.dot.smile');
  }
  if(suite!=='journey'){
    const [worldDesktop,worldMobile]=await Promise.all([makePage({width:1440,height:900}),makePage({width:390,height:844},true)]);
    const a=worldDesktop.page,b=worldMobile.page;
    await a.goto(base);await a.getByRole('tab',{name:'Around the World with Friends',exact:true}).click();
    await a.getByLabel('Display name').fill('World host');await a.getByLabel('Region',{exact:true}).selectOption('Oceania');await a.getByRole('button',{name:'Create room',exact:true}).click();
    await a.locator('.world-friends-lobby').waitFor();
    await a.getByRole('heading',{name:'Around Oceania with Friends',exact:true}).waitFor();
    const worldCode=await a.locator('.friends-room-code strong').innerText();
    await b.goto(base+'/?room='+worldCode+'&game=world');
    await b.getByLabel('Display name').fill('World guest');await b.getByRole('button',{name:'Join room',exact:true}).click();
    await b.locator('.world-friends-lobby').waitFor();
    const setWorld=async(label,option)=>{await a.getByRole('tab',{name:label,exact:true}).click();await a.getByRole('radio',{name:option,exact:true}).locator('..').click();};
    await b.getByRole('heading',{name:'Around Oceania with Friends',exact:true}).waitFor();
    await setWorld('Region','Around Africa with Friends');
    await b.getByRole('heading',{name:'Around Africa with Friends',exact:true}).waitFor();
    await setWorld('Region','Around Oceania with Friends');
    await a.getByRole('button',{name:'Start game',exact:true}).click();
    const getTarget=async page=>{const flag=page.locator('.world-friends-content .around-the-world-flag-panel img.flag');await flag.waitFor();return (await flag.getAttribute('src')).split('/').at(-1).split('.')[0];};
    const [first,second]=await Promise.all([getTarget(a),getTarget(b)]);
    assert.notEqual(first,second,'cooperative assignment differs');
    await a.locator('[data-choice="'+first+'"]').click();
    await b.locator('[data-country="'+first+'"][data-claimed="true"]').waitFor({state:'attached'});
    await a.getByText('Correct!',{exact:true}).waitFor();
    await capture(a,'world-cooperative-desktop');await capture(b,'world-cooperative-mobile');
    await a.getByRole('button',{name:'End game',exact:true}).click();
    await a.getByRole('dialog',{name:'End game?'}).getByRole('button',{name:'End game',exact:true}).click();
    await Promise.all([a,b].map(page=>page.getByRole('button',{name:'Return to lobby'}).waitFor()));
    await Promise.all([a,b].map(page=>page.getByRole('button',{name:'Return to lobby'}).click()));
    await a.waitForFunction(()=>[...document.querySelectorAll('.friends-lobby button.submit')].some(b=>!b.disabled&&b.textContent.includes('Start game')));
    await setWorld('Game type','Competitive');
    await setWorld('Time per question','No time limit');
    await b.getByRole('group',{name:'Choose your map colour'}).waitFor();
    await b.getByRole('button',{name:'Map colour 3',exact:true}).click();
    await a.waitForFunction(()=>document.querySelector('[aria-label="Map colour 3"]')?.disabled===true);
    await a.getByRole('button',{name:'Start game',exact:true}).click();
    const [sharedA,sharedB]=await Promise.all([getTarget(a),getTarget(b)]);
    assert.equal(sharedA,sharedB,'competitive question is shared');
    await b.locator('[data-choice="'+sharedB+'"]').click();
    await a.getByText('World guest claimed this country',{exact:true}).waitFor();
    await a.locator('[data-country="'+sharedB+'"][data-claimed="true"]').waitFor({state:'attached'});
    await capture(a,'world-competitive-desktop');await capture(b,'world-competitive-mobile');
    await a.getByRole('button',{name:'End game',exact:true}).click();
    await a.getByRole('dialog',{name:'End game?'}).getByRole('button',{name:'End game',exact:true}).click();
    await a.getByRole('button',{name:'Return to lobby'}).waitFor();
    assert.deepEqual([...worldDesktop.errors,...worldMobile.errors],[]);
  }
  assert.deepEqual([...desktop.errors,...mobile.errors],[]);
  timing('all assertions passed');
  console.log(engine.name()+' desktop and mobile multiplayer '+suite+' passed');
}finally{
  const cleanup=await Promise.allSettled(contexts.map(context=>context.close()));
  await close();
  timing('browser cleanup complete');
  for(const result of cleanup)if(result.status==='rejected')throw result.reason;
}
