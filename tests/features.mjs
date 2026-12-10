import {selectSetting} from './settings-controls.mjs';
import assert from 'node:assert/strict';
import {testPracticeFlows,testRegionalMap} from './practice-flows.mjs';
import {testSafeStudy} from './safe-study.mjs';
import {chromium,webkit} from 'playwright';
import {launchQaBrowser} from './qa-browser.mjs';
const base=process.env.QA_URL||'http://127.0.0.1:4173';
const suite=process.env.QA_FEATURE_SUITE??'all';
assert.ok(['all','main','main-early','main-late','practice','safe'].includes(suite),'valid feature suite');
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]].filter(([name])=>!process.env.QA_BROWSER||name.toLowerCase()===process.env.QA_BROWSER)){
  const {browser,close:closeBrowser}=await launchQaBrowser(engine,{headless:true});
  try{
    if(['all','main','main-early','main-late'].includes(suite)){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const page=await context.newPage();
    const featureStarted=performance.now();
    let lastFeature=featureStarted;
    const timing=stage=>{
      const now=performance.now();
      console.log(name+' '+suite+' '+stage+': '+Math.round(now-lastFeature)+'ms (total '+Math.round(now-featureStarted)+'ms)');
      lastFeature=now;
    };
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',error=>errors.push({message:error.message,screen:page.url()}));
    await page.goto(base);
    const settings=page.getByRole('button',{name:'New game',exact:true});
    const dialog=page.getByRole('dialog',{name:'New game'});
    await dialog.waitFor({state:'visible'});
    if(suite!=='main-late'){
    assert.equal(await page.locator('.practice').count(),0,'landing has no quiz behind the modal');
    assert.equal(await dialog.getByRole('button',{name:'Close new game'}).count(),0);
    assert.equal(await dialog.getByRole('button',{name:'Cancel',exact:true}).count(),0);
    await page.keyboard.press('Escape');
    assert.ok(await dialog.isVisible(),'initial game selection cannot be dismissed');
    await page.mouse.click(1,1);
    assert.ok(await dialog.isVisible(),'backdrop cannot dismiss initial game selection');
    assert.equal(await dialog.getByRole('heading',{name:'Game mode',exact:true}).count(),0);
    const gameTabs=dialog.getByRole('tablist',{name:'Game mode',exact:true});
    assert.ok(await gameTabs.isVisible());
    assert.equal(await gameTabs.getByRole('tab').count(),3+await gameTabs.getByRole('tab',{name:'Quiz with Friends',exact:true}).count());
    assert.equal(await gameTabs.getByRole('tab',{name:'Quiz',exact:true}).getAttribute('aria-selected'),'true');
    assert.equal(await dialog.getByRole('heading',{name:'Quiz',exact:true}).count(),0);
    const configuration=dialog.locator('.quiz-configuration');
    assert.equal(await configuration.getByRole('tab').count(),4);
    assert.equal(await configuration.getByRole('tabpanel').count(),1);
    assert.equal(await configuration.locator('.game-mode-picker').count(),0);
    const gameDescription=dialog.locator('#new-game-mode-description');
    assert.equal(await gameDescription.count(),0,'quiz needs no introductory text');
    assert.equal(await dialog.locator('.settings-note').count(),0,'fresh quiz has no replacement warning');
    await gameTabs.getByRole('tab',{name:'Around the world',exact:true}).click();
    assert.equal(await dialog.getByRole('heading',{name:'Around the world',exact:true}).count(),0);
    assert.ok(await dialog.getByRole('tabpanel',{name:'Around the world',exact:true}).isVisible());
    assert.equal(await configuration.count(),0,'non-quiz games omit the whole configuration section');
    assert.equal(await gameDescription.innerText(),'Identify all 195 countries to complete the map.');
    const worldRegions=dialog.getByRole('radiogroup',{name:'Around the world region'});
    assert.equal(await worldRegions.getByRole('radio').count(),7);
    await worldRegions.getByRole('radio',{name:'Around Europe',exact:true}).locator('..').click();
    assert.equal(await gameDescription.innerText(),'Identify all 44 countries to complete the map.');
    await worldRegions.getByRole('radio',{name:'Around the world',exact:true}).locator('..').click();
    await gameTabs.getByRole('tab',{name:'Around the world',exact:true}).click();
    assert.equal(await dialog.locator('.game-mode-description').count(),1,'non-quiz modes retain a short explanation');
    await page.keyboard.press('Shift');
    assert.equal(await gameTabs.getByRole('tab',{name:'Around the world',exact:true}).evaluate(el=>getComputedStyle(el).outlineStyle),'none','Shift after a pointer selection must not add an outline');
    assert.equal(await dialog.locator('.settings-note').count(),0,'fresh world game has no replacement warning');
    await gameTabs.getByRole('tab',{name:'Around the world',exact:true}).focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await gameTabs.getByRole('tab',{name:'Quiz',exact:true}).getAttribute('aria-selected'),'true');
    const keyboardTab=gameTabs.getByRole('tab',{name:'Quiz',exact:true});
    assert.ok(await keyboardTab.evaluate(el=>document.activeElement===el),'arrow navigation moves actual focus to the selected tab');
    assert.equal(await keyboardTab.evaluate(el=>getComputedStyle(el).outlineStyle),'solid','keyboard selection retains visible focus');
    const fits=await dialog.evaluate(node=>{const body=node.querySelector('.new-game-content');return body.scrollHeight<=body.clientHeight+1;});
    assert.ok(fits,'settings fit without scrolling on mobile');
    assert.equal(await dialog.evaluate(el=>getComputedStyle(el).animationName),'none','reduced motion disables opening animation');
    assert.ok(await dialog.getByRole('button',{name:'Start game'}).isEnabled(),'new games may reuse the same configuration');
    await selectSetting(page,'Question type','flag');
    await selectSetting(page,'Region','Oceania');
    await selectSetting(page,'Practice mode','complete');
    await selectSetting(page,'Multiple choice','similar');
    await selectSetting(page,'Spelling','flexible');
    await page.getByRole('button',{name:'Start game'}).click();
    await page.waitForFunction(()=>document.querySelector('.clues-flag .flag')?.dataset.fitted==='true');
    assert.equal(page.url(),new URL('/',base).href,'quiz keeps the root URL');
    assert.equal((await settings.innerText()).trim(),'New Game');
    assert.equal(await page.locator('#prompt').innerText(),'Quiz');
    assert.ok(await settings.locator('span').isVisible(),'New Game text remains visible on mobile');
    assert.ok(await page.getByRole('button',{name:'Settings',exact:true}).isVisible());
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
    await settings.click();
    assert.ok(await dialog.getByText('Starting replaces your unfinished quiz.',{exact:true}).isVisible());
    await selectSetting(page,'Practice mode','random');
    assert.ok(await dialog.getByRole('button',{name:'Start game'}).isEnabled(),'settings remain editable after reveal');
    assert.equal(await dialog.getByRole('button',{name:'Cancel',exact:true}).count(),0);
    assert.equal(await dialog.getByRole('button',{name:'Resume game',exact:true}).count(),0);
    await dialog.getByRole('button',{name:'Close new game',exact:true}).click();
    assert.ok(await page.locator('.revealed-answer').isVisible(),'closing the modal preserves the answered round');
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    for(let i=1;i<14;i++){
      await page.waitForFunction(n=>document.querySelector('.round').textContent.includes(String(n).padStart(2,'0')),i+1);
      await capture();
      await page.getByRole('button',{name:'Skip',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Practice complete.'}).waitFor();
    timing('completion deck and resume');
    assert.equal(visited.size,14);
    assert.ok((await page.locator('.completion-card').innerText()).includes('13 skipped'));
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('heading',{name:'Statistics',exact:true}).waitFor();
    await page.getByLabel('Statistics region').selectOption('Oceania');
    assert.ok((await page.locator('.stats-grid').innerText()).includes('14/14'));
    await page.getByRole('button',{name:'Return to game'}).click();
    await page.getByRole('button',{name:'Start again'}).click();
    await settings.click();
    await selectSetting(page,'Question type','map');
    await selectSetting(page,'Practice mode','adaptive');
    await page.getByRole('button',{name:'Start game'}).click();
    await page.locator('.clues-map .world').waitFor();
    assert.equal(await page.locator('.flag').count(),0);
    await page.reload();
    await page.locator('.clues-map .world').waitFor();
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('heading',{name:'Statistics',exact:true}).waitFor();
    await page.getByLabel('Skill',{exact:true}).selectOption('flag-type');
    await page.getByLabel('Statistics region').selectOption('Oceania');
    assert.ok((await page.locator('.stats-grid').innerText()).includes('14/14'));
    await page.getByRole('button',{name:'Return to game'}).click();
    await page.getByRole('button',{name:'Multiple choice',exact:true}).click();
    assert.equal(await page.locator('.choices button').count(),4);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1);
    assert.equal(overflow,false);
    await page.getByRole('button',{name:'Country explorer',exact:true}).click();
    await page.getByRole('textbox',{name:'Search countries'}).fill('Ghana');
    await page.getByRole('button',{name:/Ghana/}).click();
    await page.getByRole('heading',{name:'Ghana',exact:true}).waitFor();
    await page.getByText(/Population: approximately/).waitFor();
    await page.getByText(/The national capital of Ghana is Accra/).waitFor();
    await page.getByRole('button',{name:'Back to countries',exact:true}).click();
    assert.equal(await page.getByRole('textbox',{name:'Search countries'}).inputValue(),'Ghana');
    await page.getByRole('button',{name:/Ghana/}).click();
    await page.getByRole('heading',{name:'Ghana',exact:true}).waitFor();
    assert.equal(page.url(),new URL('/',base).href,'country detail keeps the root URL');
    await page.reload();
    await page.getByRole('heading',{name:'Ghana',exact:true}).waitFor();
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('heading',{name:'Statistics',exact:true}).waitFor();
    assert.equal(page.url(),new URL('/',base).href,'statistics keeps the root URL');
    await page.goBack();
    await page.getByRole('heading',{name:'Ghana',exact:true}).waitFor();
    await page.getByRole('button',{name:'Return to game'}).click();
    await settings.click();
    await selectSetting(page,'Practice mode','exam');
    await selectSetting(page,'Exam length','10');
    await page.getByRole('button',{name:'Start game'}).click();
    assert.equal(await page.getByRole('button',{name:'Reveal answer',exact:true}).count(),0);
    assert.ok(await page.getByRole('button',{name:'Country explorer',exact:true}).isDisabled());
    for(let i=0;i<10;i++){
      await page.waitForFunction(n=>document.querySelector('.round').textContent.includes(String(n).padStart(2,'0')),i+1);
      await page.getByRole('button',{name:'Skip',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Exam results'}).waitFor();
    assert.equal(await page.locator('.exam-score').innerText(),'0%');
    timing('statistics, explorer and exam');
    await settings.click();
    assert.equal(await dialog.locator('input[value="outline"],input[value="mixed"],input[value="progressive"],input[value="worldlocate"]').count(),0);
    await selectSetting(page,'Practice mode','complete');
    assert.equal(await dialog.getByRole('radiogroup',{name:'Exam length',exact:true}).count(),0);
    await selectSetting(page,'Question type','reverse');
    await page.getByRole('button',{name:'Start game'}).click();
    assert.equal(await page.locator('.choice-flag').count(),4);
    const correctId=await page.evaluate(()=>JSON.parse(localStorage.getItem('flags-app-v2')).session.target);
    assert.equal(await page.locator('.flag-facts').count(),0,'no flag facts before solving');
    await page.locator('.flag-choices button').filter({has:page.locator('img[src="/flags/'+correctId+'.svg"]')}).click();
    const facts=page.locator('.flag-facts[data-country="'+correctId+'"]');
    await facts.waitFor({state:'visible'});
    assert.ok((await facts.locator('p').innerText()).length>50);
    assert.match(await facts.getByRole('link').getAttribute('href'),/^https:\/\//);
    await page.waitForFunction(()=>document.querySelector('.round').textContent.includes('02'));
    assert.equal(await page.locator('.choice-flag').count(),4);
    assert.ok(await facts.isVisible(),'facts remain readable after auto-advance');
    const firstFact=await facts.locator('p').innerText();
    const firstIndex=await facts.getAttribute('data-fact-index');
    await facts.getByRole('button',{name:'Another fact'}).click();
    assert.notEqual(await facts.getAttribute('data-fact-index'),firstIndex);
    assert.notEqual(await facts.locator('p').innerText(),firstFact);
    const flagArt=await facts.locator('.flag-facts-art img').boundingBox();
    assert.ok(flagArt.width>65,'flag has a substantial visual column on mobile');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const seenFacts=new Set([firstFact,await facts.locator('p').innerText()]);
    assert.equal(seenFacts.size,2);
    for(let i=2;i<6;i++){
      await facts.getByRole('button',{name:'Another fact'}).click();
      const text=await facts.locator('p').innerText();
      assert.ok(!seenFacts.has(text),'all six facts are distinct before wrapping');
      seenFacts.add(text);
    }
    await facts.getByRole('button',{name:'Another fact'}).click();
    assert.equal(await facts.locator('p').innerText(),firstFact);
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('heading',{name:'Statistics',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Overview',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.progress-screen').getByLabel('Import progress file').count(),0,'data management is no longer part of Statistics');
    assert.equal(await page.getByLabel('Import progress file').isVisible(),false,'the backup input is hidden until Settings opens');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    await page.getByRole('tab',{name:'Preferences',exact:true}).click();
    const backup=await page.evaluate(()=>JSON.stringify({format:'flags-progress',version:1,stats:JSON.parse(localStorage.getItem('flags-app-v2')).stats}));
    await page.getByLabel('Import progress file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await page.getByText('Unrecognised progress file.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Replace progress',exact:true}).count(),0);
    await page.getByLabel('Import progress file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});
    await page.getByRole('button',{name:'Replace progress',exact:true}).click();
    await page.getByText('Progress imported.').waitFor();
    await page.getByRole('button',{name:'Close settings',exact:true}).click();
    await page.getByRole('button',{name:'Return to game'}).click();
    for(let i=2;i<=14;i++){
      await page.waitForFunction(n=>document.querySelector('.round').textContent.includes(String(n).padStart(2,'0')),i);
      await page.getByRole('button',{name:'Skip',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Practice complete.'}).waitFor();
    assert.ok((await page.locator('.completion-card').innerText()).includes('14 of 14 countries attempted'));
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('heading',{name:'Practice history'}).waitFor();
    await page.getByRole('button',{name:'Countries',exact:true}).click();
    await page.getByLabel('Status',{exact:true}).selectOption('all');
    await page.getByLabel('Filter country progress').fill('Australia');
    assert.equal(await page.locator('.progress-country-list li').count(),1);
    assert.ok((await page.locator('.progress-country-list').innerText()).includes('Australia'));
    await page.getByRole('button',{name:'Show mastery map'}).click();
    await page.getByLabel('Inspect country').selectOption('au');
    await page.getByRole('button',{name:'Explore country',exact:true}).waitFor();
    await page.getByRole('button',{name:'Overview',exact:true}).click();
    assert.equal(await page.getByLabel('Inspect country').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.getByRole('button',{name:'Start daily practice',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.practice-context')?.textContent.includes('Adaptive practice')&&document.querySelector('.practice-context')?.textContent.includes('0/10 completed'));
    timing('facts, history and adaptive practice');
    const beforeReset=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')));
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const preferences=page.getByRole('dialog',{name:'Settings'});
    await preferences.getByRole('tab',{name:'Preferences',exact:true}).click();
    assert.equal(await preferences.getByRole('button',{name:'Start game'}).count(),0);
    await preferences.getByRole('button',{name:'Light',exact:true}).click();
    await preferences.locator('.settings-facts-toggle').click();
    const reset=preferences.getByRole('button',{name:'Reset all data',exact:true});
    assert.ok(await reset.isEnabled(),'reset is available independently of Apply');
    await reset.click();
    await preferences.getByRole('button',{name:'Cancel reset',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')).stats),beforeReset.stats,'cancel reset preserves progress');
    await reset.click();
    await preferences.getByRole('button',{name:'Confirm reset all data',exact:true}).click();
    await preferences.waitFor({state:'hidden'});
    await page.waitForFunction(()=>{const s=JSON.parse(sessionStorage.getItem('flags-tab-v1'))?.session;return s?.roundNumber===1&&s.settings.clue==='both'&&s.settings.region==='World'&&s.settings.practice==='random'&&s.settings.difficulty==='random'&&s.settings.spelling==='exact'&&s.settings.length==='all';});
    const afterReset=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')));
    assert.ok(Object.values(afterReset.stats.skills).flatMap(Object.values).every(entry=>entry.rounds===0),'reset clears learning progress');
    assert.deepEqual(afterReset.daily,{});
    assert.deepEqual(afterReset.returnStack,[]);
    assert.equal(await page.locator('.flag-facts').count(),0);
    assert.equal(await page.evaluate(()=>localStorage.getItem('flags-fact-rotation-v1')),null);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    assert.equal(await page.evaluate(()=>localStorage.getItem('flags-show-facts')),'true');
    await page.reload();
    await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1'))?.session.roundNumber===1);
    assert.ok(await page.evaluate(()=>Object.values(JSON.parse(sessionStorage.getItem('flags-tab-v1')).stats.skills).flatMap(Object.values).every(entry=>entry.rounds===0)),'reset persists after reload');
    assert.equal(new URL(page.url()).pathname,'/');
    await dialog.waitFor({state:'visible'});
    assert.equal(await dialog.getByRole('button',{name:'Resume game',exact:true}).count(),0,'reset removes saved games');
    }
    // A new isolated context starts from the same default configuration as
    // the reset boundary above. The full unsharded flow remains available.
    await dialog.getByRole('button',{name:'Start game',exact:true}).click();
    await page.locator('.practice .flag').waitFor({state:'visible'});
    if(suite!=='main-early'){
    const originalRound=await page.locator('.practice .flag').getAttribute('src');
    const originalStats=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')).stats);
    const draft=page.locator('#country-name');
    await draft.fill('Unsubmitted answer');
    await page.getByRole('button',{name:'Country explorer',exact:true}).click();
    await page.getByRole('textbox',{name:'Search countries'}).waitFor();
    await page.goBack();
    await draft.waitFor();
    assert.equal(await page.locator('.practice .flag').getAttribute('src'),originalRound,'Back restores the same quiz country');
    assert.equal(await draft.inputValue(),'Unsubmitted answer','Back restores the typed draft');
    await settings.click();
    await dialog.getByRole('tab',{name:'Similar flags',exact:true}).click();
    assert.equal(await dialog.getByRole('tab').count(),3+await dialog.getByRole('tab',{name:'Quiz with Friends',exact:true}).count());
    await dialog.getByRole('button',{name:'Start game'}).click();
    await page.getByRole('button',{name:'Flag A',exact:true}).waitFor();
    const comparisonMap=page.getByRole('region',{name:'Country location'});
    const targetMap=comparisonMap.locator('svg.world');
    await targetMap.waitFor();
    await page.waitForFunction(()=>Number(document.querySelector('.spot-map .world')?.dataset.zoom)>1);
    const targetBefore=await targetMap.getAttribute('data-country');
    const cameraBefore=await targetMap.getAttribute('viewBox');
    assert.ok(await comparisonMap.getByRole('button',{name:'Zoom in',exact:true}).isVisible());
    assert.equal(await page.getByText('Select a flag',{exact:true}).count(),0);
    const spotBounds=await page.locator('.spot-layout').evaluate(el=>{
      const map=el.querySelector('.map-picture').getBoundingClientRect(),toolbar=el.querySelector('.map-controls').getBoundingClientRect();
      return {overlay:toolbar.left>=map.left&&toolbar.top>=map.top&&toolbar.right<=map.right&&toolbar.bottom<=map.bottom,filter:getComputedStyle(el.querySelector('.world image')).filter};
    });
    assert.ok(spotBounds.overlay,'map controls overlay the map rather than occupying a separate row');
    assert.equal(spotBounds.filter,'none','comparison map retains natural satellite colours');
    const [,mapTop,,mapHeight]=cameraBefore.split(' ').map(Number);
    assert.ok(mapTop>=-1e-7&&mapTop+mapHeight<=180+1e-7,'focused map stays inside satellite latitude bounds');
    assert.equal(await page.getByRole('group',{name:'Map style'}).count(),0);
    assert.equal(await comparisonMap.getByLabel('Map legend').count(),0);
    assert.equal(await page.locator('.spot-layout [data-claimed], .spot-layout [data-alternative]').count(),0);
    assert.ok(await page.getByText('Best streak',{exact:true}).isVisible());
    await page.keyboard.press('a');
    assert.ok(await page.locator('.game-feedback').isVisible());
    assert.equal(await page.locator('.game-correct').count(),1);
    assert.equal(await targetMap.getAttribute('data-country'),targetBefore);
    assert.equal(await targetMap.getAttribute('viewBox'),cameraBefore,'answer reveal keeps the target and camera unchanged');
    await comparisonMap.getByRole('button',{name:'Show whole world',exact:true}).click();
    await page.waitForFunction(()=>Number(document.querySelector('.spot-map .world')?.dataset.zoom)===1);
    await comparisonMap.getByRole('button',{name:'Zoom to highlighted country',exact:true}).click();
    await page.waitForFunction(()=>Number(document.querySelector('.spot-map .world')?.dataset.zoom)>1);
    await page.reload();
    await page.getByRole('button',{name:'Next pair',exact:true}).click();
    await page.waitForFunction(()=>Number(document.querySelector('.spot-map .world')?.dataset.zoom)>1);
    assert.equal(await targetMap.getAttribute('data-country'),await page.evaluate(()=>{
      const s=JSON.parse(localStorage.getItem('flags-game-spot-v1')).state;return s.deck[s.answers.length].target;
    }),'the next round frames its own target');
    assert.equal(await page.locator('.game-content progress').count(),0,'endless comparisons have no finite progress bar');
    for(let i=1;i<12;i++){
      await page.getByRole('button',{name:'Flag A',exact:true}).click();
      await page.getByRole('button',{name:'Next pair',exact:true}).click();
    }
    assert.ok(await page.getByRole('button',{name:'Flag A',exact:true}).isVisible(),'Similar flags continues beyond the old ten-round limit');
    const spotState=await page.evaluate(()=>JSON.parse(localStorage.getItem('flags-game-spot-v1')).state);
    assert.equal(spotState.answers.length,12);
    assert.ok(spotState.deck.length>=100);
    assert.equal(await page.locator('.practice').count(),0,'Spot does not mount the quiz');
    assert.equal(await page.locator('.spot-layout .around-the-world-region-card').count(),0);
    const beforeSkip=spotState.answers.filter(id=>id!==null).length;
    await page.getByRole('button',{name:'Skip pair',exact:true}).click();
    assert.ok(await page.locator('.spot-review').getByRole('status').getByText('Skipped',{exact:true}).isVisible());
    const skipped=await page.evaluate(()=>JSON.parse(localStorage.getItem('flags-game-spot-v1')).state);
    assert.equal(skipped.answers.filter(id=>id!==null).length,beforeSkip);
    await page.getByRole('button',{name:'Next pair',exact:true}).click();
    await page.getByRole('button',{name:'New game',exact:true}).click();
    await dialog.getByRole('tab',{name:'Around the world',exact:true}).click();
    assert.equal(await dialog.getByRole('tab').count(),3+await dialog.getByRole('tab',{name:'Quiz with Friends',exact:true}).count());
    await dialog.getByRole('button',{name:'Start game'}).click();
    await page.getByRole('heading',{name:'Around the world',exact:true}).waitFor();
    assert.equal(page.url(),new URL('/',base).href,'game navigation keeps the root URL');
    assert.equal(await page.getByRole('heading',{name:/Name the country|Your world/}).count(),0,'redundant visible headings removed');
    assert.equal(await page.locator('.around-the-world-question').getAttribute('aria-label'),'Name the country');
    assert.equal(await page.locator('.around-the-world-map').getAttribute('aria-label'),'World map and regional progress');
    assert.equal(await page.locator('#screen-title').evaluate(node=>getComputedStyle(node).outlineStyle),'none','programmatic heading focus has no outline');
    await page.getByLabel('How to play',{exact:true}).click();
    assert.ok(await page.getByText(/Incorrect or skipped countries return/).isVisible());
    await page.getByLabel('How to play',{exact:true}).click();
    const countriesData=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../src/countries.json',import.meta.url),'utf8')).then(JSON.parse);
    const flagImage=page.locator('.around-the-world-question .game-flag img');
    await page.waitForFunction(()=>document.querySelector('.around-the-world-question .game-flag img')?.naturalWidth>0);
    await page.waitForFunction(()=>document.querySelector('.around-the-world-question .game-flag img')?.dataset.fitted==='true');
    const flagSrc=await flagImage.getAttribute('src');
    const flagBounds=await flagImage.boundingBox();
    const entryBounds=await page.locator('.game-entry').boundingBox();
    assert.ok(flagBounds.y+flagBounds.height<=entryBounds.y+1,'flag is contained above the answer controls');
    const geometry=()=>page.locator('.around-the-world-layout').evaluate(node=>{
      const selectors=['.around-the-world-layout','.around-the-world-flag-panel','.around-the-world-controls','.around-the-world-controls>.mode-switch','.around-the-world-actions','.around-the-world-feedback','.around-the-world-map-visual','.around-the-world-map-frame','.around-the-world-regional'];
      return Object.fromEntries(selectors.map(selector=>{
        const element=selector==='.around-the-world-layout'?node:node.querySelector(selector);
        const b=element.getBoundingClientRect();return [selector,[b.x+scrollX,b.y+scrollY,b.width,b.height]];
      }));
    });
    const assertStable=(before,after,label)=>{
      const changes=Object.keys(before).filter(selector=>before[selector].some((value,index)=>Math.abs(value-after[selector][index])>=2)).map(selector=>({selector,before:before[selector],after:after[selector]}));
      assert.deepEqual(changes,[],label+' '+JSON.stringify(changes));
    };
    const beforeTyped=await geometry();
    const mapSelector=page.getByRole('group',{name:'Map style',exact:true});
    const nasaToggle=mapSelector.getByRole('button',{name:'NASA map',exact:true});
    const flatToggle=mapSelector.getByRole('button',{name:'Flat map',exact:true});
    const savedWorld=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('flags-game-aroundtheworld-v1')).state);
    const beforeMapStyle=await savedWorld();
    assert.equal(await nasaToggle.getAttribute('aria-pressed'),'true','NASA is the default map');
    assert.equal(await flatToggle.getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('.around-the-world-map').getAttribute('data-map-style'),'nasa');
    assert.equal(await page.locator('[data-nasa-imagery] image').first().getAttribute('href'),'/geography/earth.webp');
    await page.getByText('NASA Blue Marble',{exact:true}).waitFor({state:'visible'});
    const imagery=await page.locator('[data-nasa-imagery] image').first().evaluate(el=>getComputedStyle(el).filter);
    assert.ok(imagery.includes('brightness(0.77)')&&imagery.includes('contrast(0.84)')&&imagery.includes('saturate(0.42)'),'satellite image is softened independently of the overlays');
    const nasaBorder=await page.locator('.around-the-world-world-svg g[data-country]').first().evaluate(el=>({width:getComputedStyle(el).strokeWidth,opacity:getComputedStyle(el).strokeOpacity}));
    assert.equal(nasaBorder.width,'0.6px');assert.equal(nasaBorder.opacity,'0.44');
    assert.equal(await page.locator('.remaining-swatch').evaluate(el=>getComputedStyle(el).backgroundImage),'none');
    assert.equal(await page.locator('.remaining-swatch').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(116, 118, 110)');
    assert.equal(await mapSelector.getByRole('button').first().getAttribute('aria-label'),'NASA map');
    await flatToggle.click();
    assert.equal(await flatToggle.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('[data-nasa-imagery]').count(),0,'flat map does not render satellite imagery');
    assert.deepEqual(await savedWorld(),{...beforeMapStyle,mapStyle:'flat'},'switching the map preserves the entire game');
    assertStable(beforeTyped,await geometry(),'switching imagery does not resize the game');
    await nasaToggle.click();
    assert.deepEqual(await savedWorld(),beforeMapStyle);
    assertStable(beforeTyped,await geometry(),'switching back retains the same game layout');
    await flatToggle.click();
    const targetId=flagSrc.split('/').at(-1).split('.')[0];
    await page.getByRole('textbox',{name:'Country name'}).fill(countriesData.find(c=>c.id===targetId).name);
    await page.getByRole('button',{name:'Check',exact:true}).click();
    assert.ok(await page.locator('.around-the-world-feedback').getByText('Correct!',{exact:true}).isVisible());
    assert.equal(await page.locator('.around-the-world-feedback-message').getAttribute('data-result'),'correct');
    assert.equal(await page.locator('.around-the-world-actions').getAttribute('data-reviewed'),'true');
    assert.equal(await page.locator('.around-the-world-map [data-claimed="true"]').count(),1);
    const assertGoldHit=async id=>{
      const node=page.locator('.around-the-world-hit-layer [data-highlight-country="'+id+'"]');
      await page.waitForFunction(id=>{
        const el=document.querySelector('.around-the-world-hit-layer [data-highlight-country="'+id+'"]');
        if(!el)return false;
        const s=getComputedStyle(el);
        return s.fill==='rgb(255, 202, 40)'&&Math.abs(parseFloat(s.strokeWidth)-5)<.01&&Number(s.strokeOpacity)===1&&Number(s.opacity)===1;
      },id,{timeout:2000});
      assert.equal(await page.locator('.around-the-world-world-svg g[data-country="'+id+'"]').getAttribute('data-claimed'),'true');
      const highlightStyle=await node.evaluate(el=>{
        const s=getComputedStyle(el),layer=el.parentElement;
        return {stroke:s.stroke,width:parseFloat(s.strokeWidth),onTop:layer===layer.ownerSVGElement.lastElementChild,nonScaling:[...el.querySelectorAll('path,circle')].every(shape=>getComputedStyle(shape).vectorEffect==='non-scaling-stroke'),pointerEvents:s.pointerEvents};
      });
      assert.equal(highlightStyle.stroke,'rgb(255, 255, 255)','hit retains a bright white outline');
      assert.ok(Math.abs(highlightStyle.width-5)<.01&&highlightStyle.onTop&&highlightStyle.nonScaling&&highlightStyle.pointerEvents==='none','hit outline is thick, non-scaling and above every base country: '+JSON.stringify(highlightStyle));
      assert.equal(await page.locator('.around-the-world-world-svg g[data-country]').count(),195,'foreground does not duplicate semantic country nodes');
    };
    await assertGoldHit(targetId);
    assertStable(beforeTyped,await geometry(),'typed correct answer does not move layout');
    await page.reload();
    await page.getByRole('heading',{name:'Around the world',exact:true}).waitFor();
    assert.equal(page.url(),new URL('/',base).href,'root URL survives game reload');
    assert.equal(await page.locator('.around-the-world-map [data-claimed="true"]').count(),1,'saved game progress survives reload');
    assert.equal(await page.locator('.around-the-world-count strong').textContent(),'1 / 195');
    assert.equal(await page.getByRole('progressbar',{name:'World progress',exact:true}).count(),0);
    assert.equal(await page.locator('.around-the-world-world-svg g[data-highlighted="true"]').count(),0,'saved progress does not replay a gold flash');
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    const currentFlag=await flagImage.getAttribute('src');
    await page.getByRole('button',{name:'Multiple choice',exact:true}).click();
    const choices=page.locator('.around-the-world-choices button');
    assert.equal(await choices.count(),4);
    const options=await choices.evaluateAll(nodes=>nodes.map(node=>node.dataset.choice));
    assert.ok(await choices.evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node.children[1]).overflowWrap==='normal')),'country names wrap only at word boundaries');
    await page.getByRole('button',{name:'Type answer',exact:true}).click();
    await page.getByRole('button',{name:'Multiple choice',exact:true}).click();
    assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(node=>node.dataset.choice)),options);
    assert.equal(await flagImage.getAttribute('src'),currentFlag);
    await page.reload();
    await choices.first().waitFor();
    assert.equal(await page.getByRole('button',{name:'Multiple choice',exact:true}).getAttribute('aria-pressed'),'true');
    assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(node=>node.dataset.choice)),options);
    const target=currentFlag.split('/').at(-1).split('.')[0];
    const beforeChoice=await geometry();
    await page.locator('.around-the-world-choices button[data-choice="'+target+'"]').click();
    assert.ok(await page.locator('.around-the-world-feedback').getByText('Correct!',{exact:true}).isVisible());
    assert.equal(await page.locator('.around-the-world-map [data-claimed="true"]').count(),2);
    await assertGoldHit(target);
    assertStable(beforeChoice,await geometry(),'mobile correct answer does not move layout');
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    assertStable(beforeChoice,await geometry(),'mobile next round does not move layout');
    await page.getByRole('button',{name:'Skip country',exact:true}).click();
    assert.ok(await page.locator('.around-the-world-feedback-message').getByText(/^Answer: /).isVisible());
    assert.equal(await page.getByText('Try again later.',{exact:true}).count(),0);
    assertStable(beforeChoice,await geometry(),'mobile incorrect answer does not move layout');
    assert.equal(await page.locator('.around-the-world-map [data-claimed="true"]').count(),2);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    // Measure both panels in the same frame, after responsive styles settle.
    const layout=()=>page.locator('.around-the-world-layout').evaluate(node=>{
      const q=node.querySelector('.around-the-world-question').getBoundingClientRect(),m=node.querySelector('.around-the-world-map').getBoundingClientRect();
      const style=getComputedStyle(node);
      return {display:style.display,columns:style.gridTemplateColumns,viewport:innerWidth,quiz:{left:q.left,right:q.right,top:q.top,bottom:q.bottom},map:{left:m.left,right:m.right,top:m.top,bottom:m.bottom}};
    });
    const mobile=await geometry();
    assert.ok(Math.abs(mobile['.around-the-world-map-visual'][1]-mobile['.around-the-world-flag-panel'][1])<2&&mobile['.around-the-world-map-visual'][0]>=mobile['.around-the-world-flag-panel'][0]+mobile['.around-the-world-flag-panel'][2]-1,'phone clues sit side by side');
    assert.ok(mobile['.around-the-world-controls'][1]>=mobile['.around-the-world-map-visual'][1]+mobile['.around-the-world-map-visual'][3]-1,'mobile answers follow map');
    assert.ok(mobile['.around-the-world-regional'][1]>=mobile['.around-the-world-controls'][1]+mobile['.around-the-world-controls'][3]-1,'regional progress follows answers');
    await page.setViewportSize({width:1280,height:900});
    // WebKit can report the media query before laying out sections previously
    // styled display:contents. Wait for the actual desktop boxes, not just MQ.
    const waitDesktopLayout=()=>page.waitForFunction(()=>{
      const q=document.querySelector('.around-the-world-question'),m=document.querySelector('.around-the-world-map');
      if(!q||!m||!matchMedia('(min-width:900px)').matches)return false;
      const a=q.getBoundingClientRect(),b=m.getBoundingClientRect();
      return getComputedStyle(q).display==='grid'&&getComputedStyle(m).display==='grid'&&a.width>0&&b.width>0&&a.height>0&&b.height>0&&b.left>=a.right-1;
    });
    await waitDesktopLayout();
    const wide=await layout();
    assert.ok(wide.map.left>=wide.quiz.right-1&&Math.abs(wide.map.top-wide.quiz.top)<2,'wide layout keeps the map next to the question: '+JSON.stringify(wide));
    assert.ok(Math.abs(wide.quiz.bottom-wide.map.bottom)<2,'desktop panels have equal height: '+JSON.stringify(wide));
    assert.equal(await page.locator('.around-the-world-world-svg').getAttribute('viewBox'),'0 0 360 215.28','world overview uses the intended vertical enlargement');
    assert.equal(await page.locator('.around-the-world-world-svg').getAttribute('preserveAspectRatio'),'xMidYMid meet','viewport fitting does not introduce further distortion');
    assert.equal(await page.locator('.around-the-world-choices').evaluate(node=>getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length),1,'desktop choices remain in a single column');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.locator('.around-the-world-world-svg g[data-country]').first().evaluate(node=>getComputedStyle(node).animationName),'none','resting map does not animate');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const ratio=(wide.quiz.right-wide.quiz.left)/(wide.map.right-wide.map.left+wide.quiz.right-wide.quiz.left);
    assert.ok(Number.isFinite(ratio)&&Math.abs(ratio-.40)<.02,'40/60 quiz/map widths: '+JSON.stringify({ratio,wide}));
    assert.equal(await page.getByRole('heading',{name:'Regional progress',exact:true}).count(),0,'redundant regional heading removed');
    assert.equal(await page.locator('.around-the-world-regional').getAttribute('aria-label'),'Regional progress');
    const mapLayout=await page.locator('.around-the-world-map').evaluate(node=>{
      const box=selector=>node.querySelector(selector).getBoundingClientRect();
      const frame=box('.around-the-world-map-frame'),legend=box('.game-legend'),visual=box('.around-the-world-map-visual'),regional=box('.around-the-world-regional');
      const items=[...node.querySelectorAll('.game-legend>span')].map(item=>item.getBoundingClientRect());
      const rows=[...node.querySelectorAll('.game-regions>div')].map(item=>item.getBoundingClientRect());
      return {legendBelow:legend.top>=frame.bottom-1,legendGap:legend.top-frame.bottom,frameBorder:parseFloat(getComputedStyle(node.querySelector('.around-the-world-map-frame')).borderTopWidth),centred:Math.abs((items[0].left+items.at(-1).right)/2-(frame.left+frame.right)/2)<2,sectionGap:regional.top-visual.bottom,columns:getComputedStyle(node.querySelector('.game-regions')).gridTemplateColumns.trim().split(/\s+/).length,rowGap:rows[3].top-rows[0].bottom,aspect:box('.around-the-world-world-svg').width/box('.around-the-world-world-svg').height};
    });
    assert.ok(mapLayout.legendBelow&&mapLayout.centred&&mapLayout.legendGap>=7&&mapLayout.legendGap<=10&&mapLayout.frameBorder===0,'map legend has balanced breathing room and no redundant inner frame: '+JSON.stringify(mapLayout));
    assert.ok(mapLayout.columns===3&&mapLayout.rowGap>=0&&mapLayout.rowGap<=12,'three-column regional progress remains compact: '+JSON.stringify(mapLayout));
    assert.ok(Math.abs(mapLayout.aspect-360/215.28)<.035,'map retains its taller overview proportions without panel-driven stretch: '+JSON.stringify(mapLayout));
    const fullMapCoverage=await page.locator('.around-the-world-world-svg').evaluate(svg=>{
      const v=svg.viewBox.baseVal,m=svg.getScreenCTM(),b=svg.getBoundingClientRect();
      const start=new DOMPoint(v.x,v.y).matrixTransform(m),end=new DOMPoint(v.x+v.width,v.y+v.height).matrixTransform(m);
      return Math.max(Math.abs(start.x-b.left),Math.abs(end.x-b.right),Math.abs(start.y-b.top),Math.abs(end.y-b.bottom));
    });
    assert.ok(fullMapCoverage<1,'projected geography fills the entire desktop map without letterboxing: '+fullMapCoverage);
    assert.ok(mapLayout.sectionGap>=0&&mapLayout.sectionGap<=20,'no excessive gap between the map and regional progress: '+JSON.stringify(mapLayout));
    const assertDesktopSpacing=async()=>{
      const spacing=await page.locator('.around-the-world-question').evaluate(node=>{
        const b=selector=>node.querySelector(selector).getBoundingClientRect();
        const flag=b('.around-the-world-flag-panel'),mode=b('.mode-switch'),choices=b('.around-the-world-choices'),feedback=b('.around-the-world-feedback'),actions=b('.around-the-world-actions');
        return {flagToMode:mode.top-flag.bottom,modeToChoices:choices.top-mode.bottom,choicesToFeedback:feedback.top-choices.bottom,feedbackToActions:actions.top-feedback.bottom};
      });
      assert.ok(Math.abs(spacing.flagToMode-12)<1&&spacing.modeToChoices>=7&&spacing.choicesToFeedback>=7&&spacing.feedbackToActions>=7,'desktop flag, mode selector and answer controls have deliberate non-overlapping gutters: '+JSON.stringify(spacing));
    };
    await assertDesktopSpacing();
    const visuals=await geometry();
    assert.ok(Math.abs(visuals['.around-the-world-flag-panel'][2]-visuals['.around-the-world-controls'][2])<2,'flag and answer slots have equal widths');
    assert.ok(visuals['.around-the-world-flag-panel'][3]>=visuals['.around-the-world-flag-panel'][2]/1.5-2,'flag slot allows full width for common flag proportions');
    await page.waitForFunction(()=>{
      const img=document.querySelector('.around-the-world-question .game-flag img'),slot=img?.parentElement;
      if(!img?.naturalWidth||!slot)return false;
      const b=slot.getBoundingClientRect(),r=img.getBoundingClientRect();
      return Math.abs(r.width-Math.min(b.width,b.height*img.naturalWidth/img.naturalHeight))<2;
    });
    const regionCards=page.locator('.around-the-world-region-card');
    assert.equal(await regionCards.count(),6);
    assert.ok(await regionCards.locator('[data-region-country="ru"]').getAttribute('mask'),'Europe mini map fades Russia at its eastern cutoff');
    assert.equal(await regionCards.and(page.locator('[data-region="Europe"]')).locator('.region-progress-map').getAttribute('viewBox'),'153 15 91 47','Europe miniature focuses on mainland and Iceland');
    const assertRegionCards=async()=>{
      const cards=await regionCards.evaluateAll(cards=>{
        // Index the actual world-map state once per snapshot instead of
        // searching the full SVG separately for every miniature country.
        const claimed=new Map();
        for(const node of document.querySelectorAll('.around-the-world-world-svg [data-country]')){
          if(!claimed.has(node.dataset.country))claimed.set(node.dataset.country,node.dataset.claimed);
        }
        return cards.map(card=>{
        const b=card.getBoundingClientRect(),icon=card.querySelector('.region-icon').getBoundingClientRect(),name=card.querySelector('.around-the-world-region-name').getBoundingClientRect(),count=card.querySelector('.around-the-world-region-count').getBoundingClientRect();
        const countries=[...card.querySelectorAll('[data-region-country]')];
        const consistent=countries.every(node=>claimed.has(node.dataset.regionCountry)&&node.dataset.identified===claimed.get(node.dataset.regionCountry));
        return {name:card.querySelector('.around-the-world-region-name').textContent,icon:icon.height>=20&&icon.bottom<=name.top+1&&name.bottom<=count.top+1&&Math.abs((icon.left+icon.right-b.left-b.right)/2)<2,inside:count.bottom<=b.bottom+1,noBar:!card.querySelector('progress'),consistent,total:countries.length,identified:countries.filter(node=>node.dataset.identified==='true').length};
        });
      });
      assert.ok(cards.every(c=>c.icon&&c.inside&&c.noBar&&c.consistent),'region cards use actual identified-country geography without redundant progress bars: '+JSON.stringify(cards));
      assert.equal(cards.reduce((sum,c)=>sum+c.total,0),195);
    };
    await assertRegionCards();
    assert.equal(await regionCards.locator('[data-identified="true"]').count(),2);
    assert.ok(await regionCards.locator('.around-the-world-region-count').evaluateAll(nodes=>nodes.every(node=>/^\d+\s*\/\s*\d+$/.test(node.textContent))),'regional counts omit redundant units');
    assert.ok(await regionCards.locator('.region-progress-map').evaluateAll(nodes=>nodes.every(node=>node.getBoundingClientRect().height>=62)),'desktop regional maps use the available space');
    await page.waitForFunction(()=>[...document.querySelectorAll('.region-progress-map [data-identified="true"]')].every(node=>node.querySelector('path')));
    await page.setViewportSize({width:1024,height:900});
    await waitDesktopLayout();
    await assertRegionCards();
    const medium=await layout();
    assert.ok(Math.abs(medium.quiz.bottom-medium.map.bottom)<2,'equal panel heights at intermediate desktop width');
    await page.evaluate(()=>document.fonts.ready);
    const metricsGeometry=()=>page.locator('.around-the-world-content .game-metrics>span').evaluateAll(nodes=>nodes.map(node=>{const b=node.getBoundingClientRect();return [b.x,b.width];}));
    const originalMetrics=await metricsGeometry();
    const desktopMapAspect=()=>page.locator('.around-the-world-world-svg').evaluate(el=>{const b=el.getBoundingClientRect();return b.width/b.height;});
    await page.waitForFunction(()=>{const el=document.querySelector('.around-the-world-world-svg');const b=el.getBoundingClientRect();return Math.abs(b.width/b.height-360/215.28)<.035;});
    await assertDesktopSpacing();
    const reviewedDesktop=await geometry();
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    assertStable(reviewedDesktop,await geometry(),'desktop next round does not move layout');
    const skipStyle=await page.getByRole('button',{name:'Skip country',exact:true}).evaluate(node=>{const b=node.getBoundingClientRect(),p=node.parentElement.getBoundingClientRect(),s=getComputedStyle(node);return {width:b.width,parentWidth:p.width,height:b.height,border:s.borderTopWidth,background:s.backgroundColor};});
    assert.ok(Math.abs(skipStyle.width-skipStyle.parentWidth)<1&&parseFloat(skipStyle.border)>0&&skipStyle.background!=='rgba(0, 0, 0, 0)','Skip country is a full-width secondary button');
    const flagBeforeSwitch=await flagImage.boundingBox();
    const choiceBeforeSwitch=await geometry();
    await page.getByRole('button',{name:'Type answer',exact:true}).click();
    assertStable(choiceBeforeSwitch,await geometry(),'switching to typing preserves the flag slot, selector, map and footer');
    const flagAfterSwitch=await flagImage.boundingBox();
    assert.ok(['x','y','width','height'].every(key=>Math.abs(flagBeforeSwitch[key]-flagAfterSwitch[key])<2),'the flag image itself stays stationary across answer modes');
    const typingLayout=await page.locator('.around-the-world-controls').evaluate(node=>{
      const box=selector=>node.querySelector(selector).getBoundingClientRect();
      const controls=node.getBoundingClientRect(),mode=box('.mode-switch'),entry=box('.game-entry'),feedback=box('.around-the-world-feedback'),actions=box('.around-the-world-actions');
      return {above:mode.top-controls.top,below:feedback.top-entry.bottom,gutter:entry.top-mode.bottom,footerGap:actions.top-feedback.bottom,inputHeight:box('input').height};
    });
    assert.ok(Math.abs(typingLayout.above)<1&&typingLayout.below>=0&&typingLayout.gutter>=7&&typingLayout.footerGap>=7&&typingLayout.inputHeight>=54,'typing controls stay together at the top of their slot above the fixed footer: '+JSON.stringify(typingLayout));
    const typedBefore=await geometry();
    await page.getByRole('textbox',{name:'Country name'}).fill('test');
    const check=await page.getByRole('button',{name:'Check',exact:true}).evaluate(el=>({enabled:!el.disabled,background:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color}));
    assert.ok(check.enabled&&check.background!==check.color,'the enabled check button is a prominent primary action');
    await page.getByRole('textbox',{name:'Country name'}).fill('');
    assertStable(typedBefore,await geometry(),'typing does not move the flag, map or footer');
    await page.getByRole('button',{name:'Multiple choice',exact:true}).click();
    assertStable(reviewedDesktop,await geometry(),'returning to choice mode restores the reviewed layout');
    timing('game modes and desktop layout');
    const desktopTarget=(await flagImage.getAttribute('src')).split('/').at(-1).split('.')[0];
    const restingFill=await page.locator('.around-the-world-world-svg g[data-country="'+desktopTarget+'"]').evaluate(el=>getComputedStyle(el).fill);
    await page.locator('.around-the-world-choices button[data-choice="'+desktopTarget+'"]').click();
    await page.waitForFunction(({id,resting})=>{
      const el=document.querySelector('.around-the-world-hit-layer [data-highlight-country="'+id+'"]');
      if(!el)return false;
      const s=getComputedStyle(el);
      return s.fill!==resting&&s.fill!=='rgb(255, 202, 40)'&&Number(s.strokeOpacity)>0&&Number(s.strokeOpacity)<1;
    },{id:desktopTarget,resting:restingFill},{timeout:2000});
    await assertGoldHit(desktopTarget);
    assertStable(reviewedDesktop,await geometry(),'desktop correct answer does not move layout');
    assert.ok(Math.abs(await desktopMapAspect()-360/215.28)<.035,'desktop map aspect remains fixed on answer');
    const fadeOut=await page.waitForFunction(id=>{
      const el=document.querySelector('.around-the-world-hit-layer [data-highlight-country="'+id+'"]');
      if(!el)return false;
      const animation=el.getAnimations()[0],opacity=Number(getComputedStyle(el).opacity);
      if(!animation||animation.currentTime<=1650||opacity<=0||opacity>=1)return false;
      return {onTop:el.parentElement===el.ownerSVGElement.lastElementChild,finalOpacity:animation.effect.getKeyframes().at(-1).opacity};
    },desktopTarget,{timeout:4000});
    const {onTop,finalOpacity}=await fadeOut.jsonValue();
    assert.ok(onTop,'the fading country stays above its neighbours');
    assert.equal(Number(finalOpacity),0,'the whole highlight is transparent before removal');
    await page.waitForFunction(id=>{
      if(document.querySelector('.around-the-world-hit-layer [data-highlight-country="'+id+'"]'))return false;
      const el=document.querySelector('.around-the-world-map [data-country="'+id+'"]');
      if(!el||el.dataset.claimed!=='true')return false;
      const style=getComputedStyle(el),expected=style.getPropertyValue('--around-the-world-won').trim();
      const rgb=expected.slice(1).match(/../g).map(hex=>parseInt(hex,16)).join(', ');
      return style.fill==='rgb('+rgb+')';
    },desktopTarget,{timeout:4000});
    timing('real-time gold highlight lifecycle');
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    await page.getByRole('button',{name:'Skip country',exact:true}).click();
    assertStable(reviewedDesktop,await geometry(),'desktop skipped answer does not move layout');
    assert.equal(await page.locator('.around-the-world-world-svg g[data-highlighted="true"]').count(),0,'skipping never triggers gold');
    assert.deepEqual(await metricsGeometry(),originalMetrics,'metric positions remain fixed as progress changes');
    const desktopOverflow=await page.evaluate(()=>{
      const width=document.documentElement.scrollWidth;
      const offenders=[...document.querySelectorAll('.games-screen *')].filter(el=>el instanceof HTMLElement||el instanceof SVGSVGElement).map(el=>{const b=el.getBoundingClientRect();return {tag:el.tagName,class:el.getAttribute('class'),left:b.left+scrollX,right:b.right+scrollX,width:b.width};}).filter(b=>b.right>innerWidth+1||b.left< -1).slice(0,20);
      return {width,viewport:innerWidth,offenders};
    });
    assert.ok(desktopOverflow.width<=desktopOverflow.viewport,'desktop has no horizontal overflow: '+JSON.stringify(desktopOverflow));
    // Exercise the narrow end of the two-panel layout, including the breakpoint.
    for(const width of [960,920,900]){
      await page.setViewportSize({width,height:900});
      await waitDesktopLayout();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const measured=await page.locator('.around-the-world-world-svg').evaluate(el=>{const b=el.getBoundingClientRect();return {aspect:b.width/b.height,width:b.width,height:b.height,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};});
      assert.ok(Math.abs(measured.aspect-360/215.28)<.035&&measured.scrollWidth<=measured.viewport+1,'desktop map proportions and width at '+width+': '+JSON.stringify(measured));
      const panels=await layout();
      assert.ok(Math.abs(panels.quiz.bottom-panels.map.bottom)<2,'desktop panels remain aligned at '+width);
      await assertDesktopSpacing();
      await assertRegionCards();
    }
    timing('narrow desktop layout');
    const assertPhoneFits=async(label)=>{
      const bounds=await page.evaluate(()=>{
        const layout=document.querySelector('.around-the-world-layout'),r=layout.getBoundingClientRect();
        const cards=[...document.querySelectorAll('.around-the-world-region-card')];
        const flag=layout.querySelector('.around-the-world-question .flag-picture').getBoundingClientRect(),map=layout.querySelector('.around-the-world-map-frame').getBoundingClientRect(),svg=layout.querySelector('.around-the-world-world-svg').getBoundingClientRect();
        const graphic=layout.querySelector('.around-the-world-world-svg'),v=graphic.viewBox.baseVal,m=graphic.getScreenCTM();
        const start=new DOMPoint(v.x,v.y).matrixTransform(m),end=new DOMPoint(v.x+v.width,v.y+v.height).matrixTransform(m);
        const clues={centreDelta:Math.abs((flag.top+flag.bottom-map.top-map.bottom)/2),aspect:svg.width/svg.height,coverage:Math.max(Math.abs(start.x-map.left),Math.abs(end.x-map.right),Math.abs(start.y-map.top),Math.abs(end.y-map.bottom))};
        const sections=Object.fromEntries(['.screen-navigation','.help-title','.game-header','.around-the-world-map-visual','.around-the-world-controls','.around-the-world-regional','.around-the-world-feedback','.around-the-world-choices','.around-the-world-actions'].map(selector=>{const node=document.querySelector(selector);const b=node?.getBoundingClientRect();return [selector,b?[b.top+scrollY,b.height]:null];}));
        return {viewport:[innerWidth,innerHeight],layoutViewport:[document.documentElement.clientWidth,document.documentElement.clientHeight],visualViewport:[visualViewport?.width,visualViewport?.height],density:getComputedStyle(document.querySelector('.games-screen')).getPropertyValue('--phone-density').trim(),scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],bottom:r.bottom+scrollY,clues,sections,cards:cards.map(card=>{const b=card.getBoundingClientRect();return {name:card.innerText,bottom:b.bottom+scrollY};})};
      });
      assert.ok(bounds.scroll[0]<=bounds.viewport[0]+1&&bounds.scroll[1]<=bounds.viewport[1]+1&&bounds.bottom<=bounds.viewport[1]+1&&bounds.cards.every(card=>card.bottom<=bounds.viewport[1]+1),label+' fits without scrolling: '+JSON.stringify(bounds));
      assert.ok(bounds.clues.centreDelta<2&&Math.abs(bounds.clues.aspect-360/215.28)<.035&&bounds.clues.coverage<1.5,'flag and world map align without letterboxing or distorting geography: '+JSON.stringify(bounds.clues));
      if(bounds.viewport[0]===416&&bounds.viewport[1]===715){
        assert.ok(bounds.bottom<=bounds.viewport[1]-8,'real-phone approximation retains at least 8px of bottom clearance: '+JSON.stringify(bounds));
      }
    };
    const settlePhone=async viewport=>{
      const density=viewport.width<=330||viewport.height<=600?'short':viewport.width<=375||viewport.height<=700?'compact':'regular';
      const ready=(timeout=3500)=>page.waitForFunction(({viewport,density})=>{
        const screen=document.querySelector('.games-screen.wide-screen');
        return screen&&innerWidth===viewport.width&&innerHeight===viewport.height&&getComputedStyle(screen).getPropertyValue('--phone-density').trim()===density;
      },{viewport,density},{timeout,polling:100});
      const observe=()=>page.evaluate(()=>{
        const screen=document.querySelector('.games-screen.wide-screen'),style=getComputedStyle(screen);
        return {inner:[innerWidth,innerHeight],layout:[document.documentElement.clientWidth,document.documentElement.clientHeight],
          visual:[visualViewport?.width,visualViewport?.height,visualViewport?.scale],
          phoneMedia:matchMedia('(max-width:480px)').matches,
          density:style.getPropertyValue('--phone-density').trim(),narrowDensity:style.getPropertyValue('--narrow-density').trim()};
      });
      const settle=async()=>{
        if(name!=='WebKit'){await ready();return true;}
        try{await ready(750);return true;}
        catch(error){
          if(error.name!=='TimeoutError')throw error;
          const observed=await observe();
          // Known mobile emulation issue: viewport and phone MQ are correct,
          // but computed styles still describe the previous narrow layout.
          // Recover early only for that exact signature. Other rendering
          // delays still receive the full normal readiness allowance.
          const stale=observed.inner[0]===viewport.width&&observed.inner[1]===viewport.height&&
            observed.layout[0]===viewport.width&&observed.layout[1]===viewport.height&&
            observed.phoneMedia&&observed.density===''&&['regular','compact'].includes(observed.narrowDensity);
          if(stale){console.warn('Detected stale WebKit phone styles:',JSON.stringify({viewport,density,observed}));return false;}
          try{await ready();return true;}
          catch(retryError){if(retryError.name!=='TimeoutError')throw retryError;return false;}
        }
      };
      if(!await settle()){
        console.warn('Retrying WebKit phone viewport:',JSON.stringify({viewport,density,observed:await observe()}));
        // Retain the original actual-breakpoint resize recovery.
        await page.setViewportSize({width:520,height:viewport.height});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await page.setViewportSize(viewport);
        if(!await settle()){
          // Same fresh-document recovery as before; verify state and history
          // before continuing all original layout and interaction assertions.
          const before=await savedWorld(),historyEntry=await page.evaluate(()=>history.state);
          console.warn('WebKit resize did not settle; reloading at requested phone viewport');
          await page.reload();
          await page.locator('.around-the-world-layout').waitFor({state:'visible'});
          await ready();
          assert.deepEqual(await savedWorld(),before,'viewport recovery preserves the current game');
          assert.deepEqual(await page.evaluate(()=>history.state),historyEntry,'viewport recovery preserves the navigation entry');
        }
      }
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));window.scrollTo(0,0);});
    };
    for(const viewport of [{width:440,height:740},{width:416,height:715},{width:390,height:844},{width:360,height:640},{width:320,height:568}]){
      await page.setViewportSize(viewport);
      await settlePhone(viewport);
      await assertRegionCards();
      await assertPhoneFits('reviewed '+viewport.width+'x'+viewport.height);
      const reviewed=await geometry();
      if(viewport.height<=600){
        assert.ok(Math.abs(reviewed['.around-the-world-feedback'][1]-reviewed['.around-the-world-actions'][1])<1,'shortest phones share one feedback/action row');
      }
      await page.getByRole('button',{name:'Next country',exact:true}).click();
      assertStable(reviewed,await geometry(),'phone next round stays stable');
      await assertPhoneFits('unanswered '+viewport.width+'x'+viewport.height);
      await page.getByRole('button',{name:'Skip country',exact:true}).click();
      assertStable(reviewed,await geometry(),'phone skip stays stable');
      await assertPhoneFits('skipped '+viewport.width+'x'+viewport.height);
    }
    timing('five phone viewport layouts');
    for(const viewport of [{width:899,height:850},{width:840,height:850},{width:768,height:850},{width:767,height:850},{width:760,height:850},{width:740,height:850},{width:680,height:850},{width:641,height:850},{width:600,height:850},{width:561,height:850},{width:520,height:760}]){
      await page.setViewportSize(viewport);
      await page.waitForFunction(({width,height})=>{
        const screen=document.querySelector('.games-screen.wide-screen');
        const density=width<=560||height<=790?'compact':'regular';
        if(!screen||innerWidth!==width||innerHeight!==height||getComputedStyle(screen).getPropertyValue('--narrow-density').trim()!==density)return false;
        const gutter=Math.min(20,Math.max(12,width*.026));
        const selector=screen.querySelector('.around-the-world-controls>.mode-switch');
        const help=document.querySelector('.around-the-world-content .game-help summary span');
        return Math.abs(parseFloat(getComputedStyle(screen).paddingLeft)-gutter)<.1&&selector&&parseFloat(getComputedStyle(selector).paddingTop)===2&&help&&getComputedStyle(help).display==='none';
      },viewport);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await assertRegionCards();
      const header=await page.locator('.around-the-world-content .game-header').evaluate(node=>{
        const a=node.querySelector('.game-metrics').getBoundingClientRect(),b=node.querySelector('.game-header-actions').getBoundingClientRect();
        const help=node.querySelector('.game-help summary span');
        const metricsEnd=Math.max(...[...node.querySelectorAll('.game-metrics>span')].map(el=>el.getBoundingClientRect().right));
        return {metricsRight:a.right,metricsEnd,actionsLeft:b.left,overlapY:Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top),height:node.getBoundingClientRect().height,iconsOnly:getComputedStyle(help).display==='none'};
      });
      assert.ok(header.actionsLeft>=Math.max(header.metricsRight,header.metricsEnd)-1&&header.overlapY>0&&header.height<=65,'narrow header remains on one row: '+JSON.stringify({viewport,header}));
      assert.equal(header.iconsOnly,true,'narrow layouts use compact header actions');
      await assertPhoneFits('narrow window '+viewport.width+'x'+viewport.height);
      const reviewed=await geometry();
      assert.ok(Math.abs(reviewed['.around-the-world-map-visual'][1]-reviewed['.around-the-world-flag-panel'][1])<2&&reviewed['.around-the-world-controls'][1]>=reviewed['.around-the-world-map-visual'][1]+reviewed['.around-the-world-map-visual'][3]-1,'compact layout keeps the clues side by side and answers below');

      await page.getByRole('button',{name:'Next country',exact:true}).click();
      assertStable(reviewed,await geometry(),'narrow window next round stays stable');
      await page.getByRole('button',{name:'Skip country',exact:true}).click();
      assertStable(reviewed,await geometry(),'narrow window skip stays stable');
      await assertPhoneFits('narrow window reviewed '+viewport.width+'x'+viewport.height);
    }
    timing('eleven narrow viewport layouts');
    await page.setViewportSize({width:390,height:844});
    await settlePhone({width:390,height:844});
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    await page.getByRole('button',{name:'Type answer',exact:true}).click();
    await assertPhoneFits('typed phone mode');
    await page.getByRole('button',{name:'Statistics',exact:true}).click();
    await page.getByRole('button',{name:'Return to game',exact:true}).click();
    await page.locator('.around-the-world-map').waitFor({state:'visible'});
    assert.equal(page.url(),new URL('/',base).href,'statistics returns to the active game without changing the URL');
    await page.getByRole('button',{name:'New game',exact:true}).click();
    await dialog.getByRole('tab',{name:'Quiz',exact:true}).click();
    assert.equal(await dialog.getByRole('button',{name:'Resume game',exact:true}).count(),0,'the new game modal does not offer a resume action');
    assert.equal(await dialog.locator('.settings-footer-actions button').count(),1,'Start game is the sole footer action');
    await dialog.getByRole('button',{name:'Close new game',exact:true}).click();
    assert.ok(await page.locator('.around-the-world-map').isVisible(),'closing the modal does not change games');
    assert.equal(page.url(),new URL('/',base).href);
    // Browser history restores internal views without a path or hash change.
    await page.goBack();
    await page.getByRole('heading',{name:'Statistics',exact:true}).waitFor();
    await page.goBack();
    await page.locator('.around-the-world-map').waitFor({state:'visible'});
    await page.goBack();
    await page.getByRole('heading',{name:'Similar flags',exact:true}).waitFor();
    await page.goBack();
    await page.waitForFunction(()=>document.querySelector('.practice .flag')?.dataset.fitted==='true');
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.locator('.practice .flag').getAttribute('src'),originalRound);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')).stats),originalStats);
    assert.equal(page.url(),new URL('/',base).href);
    await page.goForward();
    await page.getByRole('heading',{name:'Similar flags',exact:true}).waitFor();
    assert.equal(page.url(),new URL('/',base).href);
    timing('phone mode and navigation history');
    // Region variants use the same game and root URL, with their own pool and map.
    await page.getByRole('button',{name:'New game',exact:true}).click();
    await dialog.getByRole('tab',{name:'Around the world',exact:true}).click();
    await dialog.getByRole('radio',{name:'Around Europe',exact:true}).locator('..').click();
    await dialog.getByRole('button',{name:'Start game',exact:true}).click();
    await page.getByRole('heading',{name:'Around Europe',exact:true}).waitFor();
    const europeanMap=page.locator('.around-the-world-map');
    assert.equal(await europeanMap.getAttribute('data-region'),'Europe');
    assert.equal(await europeanMap.locator('[data-country]').count(),44);
    assert.equal(await europeanMap.locator('.around-the-world-region-card').count(),0,'single-region map does not repeat progress');
    assert.equal(await europeanMap.locator('svg.around-the-world-world-svg').getAttribute('viewBox'),'149 6 95 73.7');
    await page.waitForFunction(()=>document.querySelector('.around-the-world-world-svg g[data-country="be"] path'));
    assert.equal(await europeanMap.locator('[data-country="be"] circle').count(),0,'Belgium uses its actual outline');
    const transform=await europeanMap.locator('[data-country="be"]').evaluate(el=>{const m=el.getScreenCTM();return [Math.hypot(m.a,m.b),Math.hypot(m.c,m.d)];});
    assert.ok(Math.abs(transform[1]/transform[0]-1.34)<.001,'Europe has the intended vertical enlargement');
    assert.ok(await europeanMap.locator('[data-country="ru"]').getAttribute('mask'),'Russia fades at the eastern edge');
    assert.ok(await europeanMap.locator('[data-country]').evaluateAll(nodes=>nodes.every(node=>!node.querySelector('path')||!node.querySelector('.country-marker'))),'real outlines never have extra circles');
    const markers=await europeanMap.locator('[data-country] .country-marker').evaluateAll(nodes=>nodes.map(el=>{const m=el.getScreenCTM();return Math.hypot(m.c,m.d)/Math.hypot(m.a,m.b);}));
    assert.ok(markers.every(ratio=>Math.abs(ratio-1)<.001),'fallback markers remain circular under vertical enlargement');
    await page.getByRole('button',{name:'Multiple choice',exact:true}).click();
    const regionalGame=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('flags-game-aroundtheworld-v1')).state);
    const firstRegional=await regionalGame();
    assert.equal(firstRegional.region,'Europe');
    assert.equal(firstRegional.queue.length,44);
    assert.ok(firstRegional.options.every(id=>firstRegional.queue.includes(id)));
    await page.locator('.around-the-world-choices button[data-choice="'+firstRegional.queue[0]+'"]').click();
    await page.getByRole('button',{name:'Next country',exact:true}).click();
    const beforeRegionalMap=await regionalGame();
    await page.getByRole('button',{name:'NASA map',exact:true}).click();
    assert.deepEqual(await regionalGame(),{...beforeRegionalMap,mapStyle:'nasa'});
    assert.equal(await europeanMap.locator('[data-claimed="true"]').count(),1,'satellite mode retains claimed countries');
    await page.reload();
    await page.getByRole('heading',{name:'Around Europe',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'NASA map',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await europeanMap.getAttribute('data-map-style'),'nasa');
    assert.equal((await regionalGame()).claimed.length,1);
    assert.equal((await regionalGame()).region,'Europe');
    assert.equal(page.url(),new URL('/',base).href);
    timing('regional game and map persistence');
    }
    assert.deepEqual(errors,[]);
    timing('remaining feature assertions');
    console.log('PASS '+name+' '+suite+' feature flow');
    await context.close();
    }
    if(suite==='all'||suite==='practice')await testPracticeFlows(browser,name);
    if(suite==='all'||suite==='safe'){
      // Separate browser contexts; retain both scenarios and wait for all
      // cleanup before reporting a failure or closing the shared browser.
      const results=await Promise.allSettled([testSafeStudy(browser,name),testRegionalMap(browser,name)]);
      for(const result of results)if(result.status==='rejected')throw result.reason;
    }
  }finally{
    const started=Date.now();
    await closeBrowser();
    console.log(name+' '+suite+' browser closed in '+(Date.now()-started)+'ms');
  }
}
