import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {emptyStats,defaultSettings,recordResult,progressBackup,parseProgressBackup,nextPracticeRound,loadSession} from '../src/learning.js';
import {initialSession,reduceSession,serializeSession} from '../src/engine/session.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
const clean={outcome:'correct',wrong:0,hints:0,switched:false,confusions:[]};
test('daily history counts only recorded outcomes and round trips with legacy backup compatibility',()=>{
  let stats=recordResult(emptyStats(),'both-type','fr',clean,0);
  stats=recordResult(stats,'both-type','gb',{...clean,hints:1},1000);
  stats=recordResult(stats,'flag-type','fr',clean,86400000);
  assert.deepEqual(stats.history['both-type']['1970-01-01'],{rounds:2,clean:1,mastered:0});
  assert.deepEqual(parseProgressBackup(progressBackup(stats),countries),stats);
  const legacy={...stats};delete legacy.history;
  assert.deepEqual(parseProgressBackup(progressBackup(legacy),countries),legacy);
  const bad=structuredClone(stats);bad.history['both-type']['1970-01-01'].clean=3;
  assert.throws(()=>parseProgressBackup(progressBackup(bad),countries));
});
test('history remains bounded without deleting cumulative totals',()=>{
  let stats=emptyStats();
  for(let i=0;i<370;i++)stats=recordResult(stats,'flag-type','fr',clean,i*86400000);
  assert.equal(Object.keys(stats.history['flag-type']).length,366);
  assert.equal(stats.skills['flag-type'].fr.rounds,370);
});
test('finite non-exam session records assisted and revealed outcomes once and restores them',()=>{
  const settings={...defaultSettings,practice:'complete'};
  const round=nextPracticeRound(countries,settings,emptyStats(),'type');
  let s=initialSession({settings,mode:'type',stats:emptyStats(),round,roundToken:'one'});
  s=reduceSession(s,{type:'HINT'});
  s=reduceSession(s,{type:'FINISH',outcome:'reveal',now:0});
  assert.equal(s.examResults.length,1);assert.equal(s.examResults[0].clean,false);
  assert.equal(s.examResults[0].outcome,'reveal');
  assert.equal(reduceSession(s,{type:'FINISH',outcome:'reveal',now:1}),s);
  assert.deepEqual(loadSession(countries,settings,'type',serializeSession(s)).examResults,s.examResults);
  // Daily practice remains a bounded non-exam session with its own limit.
  const dailySettings={...defaultSettings,practice:'adaptive',length:'10'};
  const daily={...s,settings:dailySettings,kind:'daily'};
  assert.deepEqual(loadSession(countries,dailySettings,'type',serializeSession(daily)).examResults,daily.examResults);
});
