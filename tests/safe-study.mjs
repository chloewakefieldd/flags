import {openPractice} from './open-practice.mjs';
import {selectSetting} from './settings-controls.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base=process.env.QA_URL||'http://127.0.0.1:4173';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
const byId=new Map(countries.map(c=>[c.id,c]));
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const tab=p=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('flags-tab-v1')));
const rounds=p=>p.evaluate(()=>Object.values(JSON.parse(sessionStorage.getItem('flags-tab-v1')).stats.skills).flatMap(Object.values).reduce((n,e)=>n+e.rounds,0));
const waitRound=(p,n)=>p.waitForFunction(n=>JSON.parse(sessionStorage.getItem('flags-tab-v1'))?.session.roundNumber===n,n);
async function configure(p,options){
  const dialog=p.getByRole('dialog',{name:'New game'});
  if(!await dialog.isVisible())await btn(p,'New game').click();
  for(const [label,value] of Object.entries(options))await selectSetting(p,label,value);
  await btn(p,'Start game').click();
}
async function waitTotal(p,total){
  await p.waitForFunction(total=>Object.values(JSON.parse(sessionStorage.getItem('flags-tab-v1'))?.stats.skills??{}).flatMap(Object.values).reduce((n,e)=>n+e.rounds,0)===total,total);
}
export async function testSafeStudy(browser,name){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await openPractice(page,base);
  await configure(page,{Region:'Europe'});
  await btn(page,'Skip').click();await waitRound(page,2);
  await page.locator('#country-name').fill('unfinished Europe draft');
  const interrupted=(await tab(page)).session;
  await btn(page,'Daily practice · 10 countries').click();
  await btn(page,'Skip').click();await waitRound(page,2);
  await btn(page,'Pause daily practice').click();await waitRound(page,2);
  await page.reload();
  assert.equal((await tab(page)).session.target,interrupted.target);
  assert.deepEqual((await tab(page)).session.settings,interrupted.settings);
  assert.equal(await page.locator('#country-name').inputValue(),'unfinished Europe draft');
  const second=await context.newPage();
  second.on('pageerror',e=>errors.push(e.message));
  await openPractice(second,base);
  await waitRound(second,2);
  await btn(page,'Skip').click();await waitRound(page,3);
  await btn(second,'Multiple choice').click();
  await waitTotal(second,3);
  assert.equal((await tab(second)).session.roundNumber,2);
  await second.reload();assert.equal(await rounds(second),3);
  await btn(page,'Challenge someone').click();
  const link=await page.getByLabel('Challenge link').inputValue();
  await btn(page,'Return to game').click();
  const beforeChallenge=(await tab(second)).session;
  assert.equal(new URL(link).pathname,'/','challenge links use the root');
  await second.goto(link);await btn(second,'Play challenge').waitFor();
  await second.waitForURL(new URL('/',base).href);
  await btn(second,'Play challenge').click();
  await btn(second,'Skip').click();await waitRound(second,2);
  await waitTotal(page,4);
  await btn(second,'Leave challenge').click();await waitRound(second,beforeChallenge.roundNumber);
  assert.equal((await tab(second)).session.target,beforeChallenge.target);
  assert.equal((await tab(second)).session.mode,beforeChallenge.mode);
  assert.deepEqual((await tab(second)).session.settings,beforeChallenge.settings);
  // Study has neither answer controls nor score changes, and reload preserves it.
  await configure(page,{'Question type':'study'});
  const study=(await tab(page)).session;
  assert.ok(await page.locator('.flag').isVisible());
  assert.ok(await page.locator('.world').isVisible());
  assert.ok((await page.locator('#prompt').innerText()).includes(byId.get(study.target).name));
  assert.equal(await page.getByRole('button',{name:'Check answer',exact:true}).count(),0);
  await btn(page,'Next country').click();await waitRound(page,2);
  const studyStatsBeforeReload=(await tab(page)).stats;
  // Reload retains the previous sessionStorage until the React mount effect
  // persists the newly restored snapshot. Wait for the new document's commit.
  await page.reload();
  await page.locator('.practice .flag').waitFor({state:'visible'});
  await waitRound(page,2);
  try{await waitTotal(page,4);}catch(error){
    console.error('Restored study statistics:',JSON.stringify((await tab(page))?.stats));
    throw error;
  }
  assert.equal(await rounds(page),4);
  assert.deepEqual((await tab(page)).stats,studyStatsBeforeReload,'study reload must not mutate learning statistics');
  assert.equal(await page.evaluate(()=>window.history.scrollRestoration),'manual','scroll restoration uses the browser History API');
  await configure(page,{'Question type':'flag',Region:'Oceania','Practice mode':'complete'});
  for(let i=1;i<=3;i++){await waitRound(page,i);await btn(page,'Skip').click();}
  await waitRound(page,4);assert.equal(await rounds(page),7);
  await btn(page,'Country explorer').click();
  await page.getByRole('textbox',{name:'Search countries'}).fill('cote');
  await page.getByRole('button',{name:/Côte d.Ivoire/}).click();
  await page.getByRole('heading',{name:/Côte d.Ivoire/}).waitFor();
  await page.getByRole('button',{name:/Practise weakest skill/}).click();
  const focus=(await tab(page)).session;assert.equal(focus.kind,'focus');assert.equal(focus.target,'ci');assert.equal(focus.mode,'type');
  // A typed confusion produces a pair drill with exactly the two countries.
  await page.locator('#country-name').fill('Ireland');await btn(page,'Check answer').click();
  assert.equal(await page.locator('.flag-facts').count(),0,'wrong answer must not reveal facts');
  await page.locator('#country-name').fill(byId.get('ci').name);await btn(page,'Check answer').click();
  const facts=page.locator('.flag-facts[data-country="ci"]');
  await facts.waitFor({state:'visible'});
  assert.ok((await facts.locator('p').innerText()).includes('savannah'));
  await page.getByText('Compare with Ireland',{exact:true}).click();
  await btn(page,'Practise this pair').click();
  const pair=(await tab(page)).session;
  assert.equal(pair.kind,'pair');assert.deepEqual(new Set(pair.deck.map(r=>r.target)),new Set(['ci','ie']));
  assert.equal(await btn(page,'Reveal answer').count(),0);
  for(let i=1;i<=2;i++){
    await waitRound(page,i);const s=(await tab(page)).session;
    await page.locator('#country-name').fill(byId.get(s.target).name);await btn(page,'Check answer').click();
  }
  await page.getByRole('heading',{name:'Pair practice results'}).waitFor();
  await btn(page,'Statistics').click();
  await btn(page,'Settings').click();
  await page.getByRole('tab',{name:'Preferences',exact:true}).click();
  await btn(page,'Reset all data').click();await btn(page,'Cancel reset').click();
  assert.ok(await rounds(page)>0);
  await btn(page,'Reset all data').click();await btn(page,'Confirm reset all data').click();
  await waitRound(page,1);await waitTotal(page,0);await waitTotal(second,0);
  await second.reload();await waitTotal(second,0);
  assert.deepEqual((await tab(page)).daily,{});
  assert.deepEqual((await tab(page)).returnStack,[]);
  assert.equal(await page.locator('.flag-facts').count(),0,'reset clears last correct facts');
  assert.equal(await page.evaluate(()=>localStorage.getItem('flags-fact-rotation-v1')),null,'reset clears fact rotation');
  // Applying new settings from a revealed round must neither be blocked
  // nor record that already-committed answer twice.
  await configure(page,{'Question type':'flag','Practice mode':'random'});
  await btn(page,'Reveal answer').click();
  await page.locator('.revealed-answer').waitFor();
  const beforeChange=await rounds(page);
  await configure(page,{'Question type':'study'});
  await waitRound(page,1);
  assert.equal((await tab(page)).session.settings.clue,'study');
  assert.equal((await tab(page)).session.outcome,null);
  assert.equal(await rounds(page),beforeChange);
  assert.deepEqual(errors,[]);
  console.log('PASS '+name+' cross-tab progress, interrupted resume, study, targeted pair and reset');
  await context.close();
}
