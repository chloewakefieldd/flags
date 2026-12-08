import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildChallenge,encodeChallenge,decodeChallenge,retryDeck,materialise} from '../src/engine/decks.js';
import {defaultSettings,emptyStats,loadSession,nextPracticeRound} from '../src/learning.js';
import {initialSession,reduceSession,serializeSession} from '../src/engine/session.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
const stats=emptyStats();
const settings={...defaultSettings,region:'Oceania',length:'10'};
const round=nextPracticeRound(countries,settings,stats,'type');
const base=initialSession({settings,stats,round,mode:'type',roundToken:'start'});

test('an invitation reproduces all ten questions independently of local history',()=>{
  const challenge=buildChallenge(base,countries);
  const code=encodeChallenge(challenge);
  const link=decodeChallenge(code,countries);
  assert.deepEqual(link.deck,challenge.deck);
  assert.equal(link.score,null);
  assert.deepEqual(materialise(link.deck[0],countries),round);
  const altered=structuredClone(challenge);
  altered.deck[9]=altered.deck[0];
  assert.equal(decodeChallenge(encodeChallenge(altered),countries),null);
  assert.equal(decodeChallenge(code.slice(0,-4),countries),null);
  assert.equal(decodeChallenge('!invalid',countries),null);
});

test('retries preserve only missed and assisted questions with their original choices and modes',()=>{
  const {deck}=buildChallenge(base,countries);
  const results=deck.map((question,i)=>({id:question.target,question:{...question,mode:i%2?'choice':'type'},clean:i>2,outcome:i===0?'skip':'correct'}));
  const s={...base,examResults:results,completed:true};
  assert.deepEqual(retryDeck(s,countries),results.slice(0,3).map(row=>row.question));
  assert.equal(buildChallenge(s,countries).score,7);
  const retry=retryDeck(s,countries);
  let run=reduceSession(base,{type:'START',settings,mode:retry[0].mode,round:materialise(retry[0],countries),roundToken:'one',plan:{kind:'retry',deck:retry}});
  run=reduceSession(run,{type:'FINISH',outcome:'skip',now:10});
  run=reduceSession(run,{type:'ADVANCE',roundToken:'one',nextToken:'two',round:materialise(retry[1],countries)});
  assert.equal(run.mode,'choice');
  const saved=loadSession(countries,settings,run.mode,serializeSession(run));
  assert.deepEqual(saved.deck,retry);
  assert.deepEqual(saved.visited,[retry[0].target]);
});

test('unbounded practice keeps only ten recent shareable rounds',()=>{
  let run={...base,settings:{...settings,length:'all'}};
  for(let i=0;i<12;i++){
    run=reduceSession(run,{type:'FINISH',outcome:'correct',now:i});
    run=reduceSession(run,{type:'ADVANCE',roundToken:run.roundToken,nextToken:'next'+i,round});
  }
  assert.equal(run.examResults.length,10);
  assert.equal(run.stats.skills['both-type'][round.target.id].rounds,12);
});

test('mixed challenge links preserve each concrete clue and its choices',()=>{
  const mixed={...settings,clue:'mixed'};
  const first=nextPracticeRound(countries,mixed,stats,'type');
  const session=initialSession({settings:mixed,stats,round:first,mode:'type',roundToken:'mixed'});
  const original=buildChallenge(session,countries), decoded=decodeChallenge(encodeChallenge(original),countries);
  assert.ok(decoded);assert.deepEqual(decoded.deck,original.deck);
  assert.ok(decoded.deck.every(row=>['flag','outline','map','reverse'].includes(row.clue)));
  assert.ok(decoded.deck.some(row=>row.clue==='reverse'));
  assert.ok(decoded.deck.filter(row=>row.clue==='reverse').every(row=>row.mode==='choice'));
  // Version 2 links from earlier releases still reproduce their original questions.
  const older=original.deck.map(row=>({...row,clue:row.clue==='reverse'?'flag':row.clue}));
  const codes={flag:'f',outline:'o',map:'m'};
  const legacy=btoa(JSON.stringify([2,'mixed',mixed.region,mixed.spelling,older.map(row=>row.target+row.choices.join('')+(row.mode==='type'?'t':'c')+codes[row.clue]),null])).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  assert.deepEqual(decodeChallenge(legacy,countries).deck,older);
  assert.deepEqual(materialise(decoded.deck[0],countries),first);
});
test('study advances without recording a score and mixed rounds use the concrete skill',()=>{
  const study={...settings,clue:'study'};
  let run=initialSession({settings:study,stats,round,mode:'type',roundToken:'study'});
  assert.equal(reduceSession(run,{type:'FINISH',outcome:'correct',now:0}),run);
  run=reduceSession(run,{type:'STUDY_NEXT',roundToken:'study',round,nextToken:'new'});
  assert.equal(run.roundNumber,2);assert.deepEqual(run.stats,stats);
  const mixed={...settings,clue:'mixed'}, question={...round,clue:'map'};
  run=initialSession({settings:mixed,stats,round:question,mode:'type',roundToken:'mixed'});
  run=reduceSession(run,{type:'FINISH',outcome:'correct',now:0});
  assert.equal(run.stats.skills['map-type'][round.target.id].rounds,1);
  assert.equal(run.stats.skills['mixed-type'],undefined);
  assert.equal(loadSession(countries,mixed,'type',serializeSession(run)).round.clue,'map');
});
