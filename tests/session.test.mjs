import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initialSession,reduceSession,serializeSession} from '../src/engine/session.js';
import {readSnapshot,writeSnapshot,readDraft,writeDraft} from '../src/storage/snapshot.js';
import {defaultSettings,emptyStats,nextPracticeRound,loadSession} from '../src/learning.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
const round=nextPracticeRound(countries,defaultSettings,emptyStats(),'type',[],undefined,()=>.1);
const start=()=>initialSession({settings:defaultSettings,mode:'type',stats:emptyStats(),round,roundToken:'one'});
test('a round outcome is committed exactly once and stale advancement is ignored',()=>{
  const a={type:'FINISH',outcome:'correct',value:round.target.name,now:0};
  const s=reduceSession(start(),a);
  assert.equal(reduceSession(s,a),s);
  assert.equal(s.stats.skills['both-type'][round.target.id].rounds,1);
  assert.equal(reduceSession(s,{type:'ADVANCE',roundToken:'stale'}),s);
  const next=reduceSession(s,{type:'ADVANCE',roundToken:'one',round,nextToken:'two'});
  assert.equal(next.roundNumber,2);assert.equal(next.outcome,null);
  assert.equal(reduceSession(next,{type:'ADVANCE',roundToken:'one'}),next);
});
test('atomic snapshot and draft restore; unavailable storage reports failure',()=>{
  const data=new Map(), storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const s=reduceSession(start(),{type:'HINT'});
  assert.ok(writeSnapshot(serializeSession(s),s.stats,storage));
  assert.ok(writeDraft('one','unfinished',storage));
  const saved=readSnapshot(storage);
  assert.equal(loadSession(countries,defaultSettings,'type',saved.session).attempts.hints,1);
  assert.equal(readDraft(saved.session,storage),'unfinished');
  assert.equal(readDraft({roundToken:'two'},storage),null);
  assert.equal(writeSnapshot(saved.session,saved.stats,{setItem(){throw Error('quota')}}),false);
});
test('exam mixed outcomes are counted exactly once',()=>{
  let s=initialSession({settings:{...defaultSettings,practice:'exam'},mode:'choice',stats:emptyStats(),round,roundToken:'one'});
  for(const [i,outcome] of ['wrong','correct','skip'].entries()){
    s=reduceSession(s,{type:'FINISH',outcome,value:'answer',now:i});
    if(i<2)s=reduceSession(s,{type:'ADVANCE',roundToken:s.roundToken,round,nextToken:String(i)});
  }
  assert.deepEqual(s.sessionResults,{correct:1,skip:1,reveal:0,wrong:1});
  assert.equal(s.examResults.length,3);
});

test('outline fit keeps dateline pieces together and zooms small countries more',async()=>{
  const {outlineMetrics,fitOutline}=await import('../src/engine/geography.js');
  const tiny=outlineMetrics('M359,90 359.2,90.1 359.1,90.2Z M0.1,90 0.2,90.2 0.3,90.1Z',359);
  assert.ok(tiny.width<2);
  const big=outlineMetrics('M100,20 250,20 250,100 100,100Z',175);
  assert.ok(fitOutline(tiny,{w:540,h:270},[359,90]).zoom>fitOutline(big,{w:540,h:270},[175,60]).zoom);
});
