import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {regions,regionOf,defaultSettings,emptyStats,eligible,nextPracticeRound,loadSettings,finiteSession,sessionLimit,recordResult,summary,flexibleMatch,progressBackup,parseProgressBackup} from '../src/learning.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
test('every country has exactly one region',()=>{
  const ids=Object.values(regions).flatMap(s=>s.split(' '));
  assert.equal(ids.length,195);assert.equal(new Set(ids).size,195);
  assert.ok(countries.every(c=>regionOf(c.id)));
});
test('completion has no repeated targets and regional choices',()=>{
  const settings={...defaultSettings,region:'Oceania',practice:'complete'};
  const visited=[];
  let round;
  while(round=nextPracticeRound(countries,settings,emptyStats(),'type',visited,visited.at(-1),()=>.4)){
    assert.ok(!visited.includes(round.target.id));assert.equal(round.choices.length,4);
    assert.equal(new Set(round.choices.map(c=>c.id)).size,4);
    assert.ok(round.choices.every(c=>regionOf(c.id)==='Oceania'));
    visited.push(round.target.id);
  }
  assert.equal(visited.length,eligible(countries,settings).length);
});
test('review and mastery are per skill; assisted outcomes cannot increase mastery',()=>{
  let stats=emptyStats();
  const clean={outcome:'correct',wrong:0,hints:0,switched:false};
  for(const day of [0,1,4,11])stats=recordResult(stats,'flag-type','fr',clean,day*86400000);
  assert.equal(summary(stats,'flag-type',countries).mastered,1);
  assert.equal(summary(stats,'map-type',countries).seen,0);
  stats=recordResult(stats,'flag-type','fr',{...clean,hints:1},12*86400000);
  assert.equal(summary(stats,'flag-type',countries).mastered,0);
  const round=nextPracticeRound(countries,{...defaultSettings,clue:'flag',practice:'mistakes'},stats,'type');
  assert.equal(round.target.id,'fr');
});
test('flexible spelling is optional and does not accept different country names',()=>{
  assert.ok(flexibleMatch(" cote d’ivoire ","Côte d'Ivoire"));
  assert.ok(!flexibleMatch('Congo','Democratic Republic of the Congo'));
});
test('adaptive selection and difficult alternatives contain distinct countries',()=>{
  const settings={...defaultSettings,practice:'adaptive',difficulty:'similar'};
  const r=nextPracticeRound(countries,settings,emptyStats(),'choice',[],'fr',()=>.1);
  assert.notEqual(r.target.id,'fr');assert.equal(new Set(r.choices.map(c=>c.id)).size,4);
});

test('short exams stop at the requested length without repeating targets',()=>{
  const settings=loadSettings({...defaultSettings,practice:'exam',length:'10'});
  const visited=[];
  for(let i=0;i<10;i++){
    const r=nextPracticeRound(countries,settings,emptyStats(),'type',visited,visited.at(-1),()=>.2);
    assert.ok(!visited.includes(r.target.id));visited.push(r.target.id);
  }
  assert.equal(nextPracticeRound(countries,settings,emptyStats(),'type',visited),null);
});
test('confusion history increases priority of recognised mistakes',()=>{
  const stats=recordResult(emptyStats(),'both-choice','td',{outcome:'correct',wrong:1,hints:0,switched:false,confusions:['ro']},0);
  assert.equal(stats.skills['both-choice'].td.confusions.ro,1);
  const r=nextPracticeRound(countries,{...defaultSettings,practice:'confusions'},stats,'choice',[],undefined,()=>0);
  assert.equal(r.target.id,'td');assert.ok(r.choices.some(c=>c.id==='ro'));
});

test('progress backup validates and round trips without losing learning history',()=>{
  const stats=recordResult(emptyStats(),'reverse-choice','fr',{outcome:'correct',wrong:0,hints:0,switched:false},0);
  assert.deepEqual(parseProgressBackup(progressBackup(stats),countries),stats);
  assert.throws(()=>parseProgressBackup({format:'flags-progress',version:1,stats:{skills:{invalid:{}},streak:0,bestStreak:0}},countries));
});

test('same-day recall cannot inflate long-term mastery',()=>{
  let stats=emptyStats();
  const clean={outcome:'correct',wrong:0,hints:0,switched:false};
  for(let i=0;i<8;i++)stats=recordResult(stats,'flag-type','fr',clean,i*1000);
  assert.equal(stats.skills['flag-type'].fr.retentionLevel,1);
  assert.equal(summary(stats,'flag-type',countries).mastered,0);
  assert.equal(stats.skills['flag-type'].fr.due,86400000);
});
test('adaptive practice prioritises due reviews over unseen and early reviews',()=>{
  const clean={outcome:'correct',wrong:0,hints:0,switched:false};
  let stats=recordResult(emptyStats(),'both-type','fr',clean,0);
  stats=recordResult(stats,'both-type','gb',clean,86400000);
  const settings={...defaultSettings,practice:'adaptive'};
  assert.equal(nextPracticeRound(countries,settings,stats,'type',[],undefined,()=>.99,86400000).target.id,'fr');
});
test('legacy familiarity is retained but is not verified retention',()=>{
  const clean={outcome:'correct',wrong:0,hints:0,switched:false};
  const stats=recordResult(emptyStats(),'flag-type','fr',clean,0);
  delete stats.skills['flag-type'].fr.retentionLevel;
  stats.skills['flag-type'].fr.level=5;
  const imported=parseProgressBackup(progressBackup(stats),countries);
  assert.equal(imported.skills['flag-type'].fr.level,5);
  assert.equal(summary(imported,'flag-type',countries).mastered,0);
});

test('mixed practice rotates untrained clues and prefers the weaker skill of a selected country',()=>{
  const settings={...defaultSettings,clue:'mixed',practice:'complete'};
  const visited=[],clues=[];
  let previous;
  for(let i=0;i<10;i++){
    const r=nextPracticeRound(countries,settings,emptyStats(),'type',visited,visited.at(-1),()=>0,0,previous);
    assert.ok(!visited.includes(r.target.id));visited.push(r.target.id);clues.push(r.clue);previous=r.clue;
  }
  assert.deepEqual(clues.slice(0,3),['flag','outline','map']);
  const country=countries[0], clean={outcome:'correct',wrong:0,hints:0,switched:false,confusions:[]};
  let stats=emptyStats();
  for(const clue of ['flag','outline'])for(const day of [0,1,4,11])stats=recordResult(stats,clue+'-type',country.id,clean,day*86400000);
  stats=recordResult(stats,'map-type',country.id,{...clean,outcome:'wrong',wrong:1},11*86400000);
  const r=nextPracticeRound(countries,settings,stats,'type',[],undefined,()=>0,12*86400000);
  assert.equal(r.target.id,country.id);assert.equal(r.clue,'map');
});

test('legacy practice limits are removed while exam and daily limits are preserved',()=>{
  for(const practice of ['random','adaptive','complete','mistakes','confusions']){
    const settings=loadSettings({...defaultSettings,practice,region:'Oceania',length:'10'});
    assert.equal(settings.length,'all',practice);
    assert.equal(finiteSession(settings),practice==='complete');
    assert.equal(sessionLimit(settings,eligible(countries,settings)),14);
  }
  assert.equal(loadSettings({...defaultSettings,clue:'study',length:'20'}).length,'all');
  const random=loadSettings({...defaultSettings,region:'Oceania',length:'10'});
  const visited=eligible(countries,random).slice(0,10).map(c=>c.id);
  assert.ok(nextPracticeRound(countries,random,emptyStats(),'type',visited,visited.at(-1)),'ordinary practice continues past the former cap');
  const daily=loadSettings({...defaultSettings,practice:'adaptive',region:'Oceania'},'daily');
  assert.equal(daily.length,'10');
  assert.equal(sessionLimit(daily,eligible(countries,daily)),10);
  assert.equal(nextPracticeRound(countries,daily,emptyStats(),'type',visited),null);
  const exam=loadSettings({...defaultSettings,practice:'exam',region:'Oceania',length:'50'});
  assert.equal(sessionLimit(exam,eligible(countries,exam)),14);
});
