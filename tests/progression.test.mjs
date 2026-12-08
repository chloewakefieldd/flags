import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {progressionStage,progressiveSkill,stages,countryDistanceKm} from '../src/engine/progression.js';
import {defaultSettings,emptyStats,recordResult,nextPracticeRound,loadSession} from '../src/learning.js';
import {initialSession,reduceSession,serializeSession} from '../src/engine/session.js';
import {buildChallenge,encodeChallenge,decodeChallenge,targetedDeck} from '../src/engine/decks.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
const target=countries[0],clean={outcome:'correct',wrong:0,hints:0,switched:false,confusions:[]};
test('progression unlocks each stage independently and prioritises overdue prerequisites',()=>{
 let stats=emptyStats();assert.equal(progressionStage(stats,target.id),1);
 for(const [index,stage] of stages.entries()){
  for(const skill of stage){
   assert.deepEqual(progressiveSkill(stats,target.id,0),skill);
   stats=recordResult(stats,skill.clue+'-'+skill.mode,target.id,clean,0);
  }
  assert.equal(progressionStage(stats,target.id),index+2);
 }
 assert.equal(progressionStage(stats,countries[1].id),1);
 assert.deepEqual(progressiveSkill(stats,target.id,86400000),stages[0][0]);
 stats=recordResult(stats,'both-choice',target.id,{...clean,outcome:'wrong',wrong:1},86400000);
 assert.equal(progressionStage(stats,target.id),1);
});
test('dynamic round modes are persisted, scored per concrete skill and challenge links round trip',()=>{
 const settings={...defaultSettings,clue:'progressive',length:'10'};
 const stats=emptyStats(),round=nextPracticeRound(countries,settings,stats,'type',[],undefined,()=>0,0);
 let s=initialSession({settings,mode:'type',stats,round,roundToken:'first'});
 assert.equal(s.mode,'choice');
 s=reduceSession(s,{type:'FINISH',outcome:'correct',value:target.name,now:0});
 assert.equal(s.stats.skills['both-choice'][round.target.id].rounds,1);
 assert.equal(loadSession(countries,settings,s.mode,serializeSession(s)).round.clue,'both');
 const next={...round,clue:'flag',mode:'type'};
 s=reduceSession(s,{type:'ADVANCE',roundToken:'first',round:next,nextToken:'second'});
 assert.equal(s.mode,'type');
 const challenge=buildChallenge(s,countries),link=decodeChallenge(encodeChallenge(challenge),countries);
 assert.deepEqual(link.deck,challenge.deck);
});
test('mixed includes reverse and returns to preferred typed mode afterwards',()=>{
 const settings={...defaultSettings,clue:'mixed',length:'10'};
 let previous,visited=[];
 const rounds=[];
 for(let n=0;n<5;n++){
  const r=nextPracticeRound(countries,settings,emptyStats(),'type',visited,visited.at(-1),()=>0,0,previous);
  rounds.push([r.clue,r.mode]);visited.push(r.target.id);previous=r.clue;
 }
 assert.deepEqual(rounds,[['flag','type'],['outline','type'],['map','type'],['reverse','choice'],['flag','type']]);
});
test('world map skill is distinct, and distance wraps the dateline',()=>{
 const a={...target,point:[359,90]},b={...target,point:[1,90]};
 assert.ok(countryDistanceKm(a,b)>220&&countryDistanceKm(a,b)<225);
 assert.equal(countryDistanceKm(a,a),0);
 const stats=recordResult(emptyStats(),'worldlocate-choice',target.id,clean,0);
 assert.equal(stats.skills['locate-choice'],undefined);
});
test('pair choices always include both members',()=>{
 const deck=targetedDeck(['ie','ci'],countries,'choice',()=>0);
 assert.equal(deck.length,2);
 for(const row of deck)assert.ok(row.choices.includes('ie')&&row.choices.includes('ci')&&new Set(row.choices).size===4);
});
