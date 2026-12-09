import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newSpot,spotAnswer,spotNext,spotAnswered,newAroundTheWorld,aroundTheWorldAnswer,aroundTheWorldNext} from '../src/engine/games.js';
import {otherGameResult,spotResult,readGameResults,saveGameResult,clearGameResults,bestResult,missedCountries,parseGameResults} from '../src/engine/game-results.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
function storage(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
test('comparison batches are recorded once before endless play continues, and reset epochs isolate results',()=>{
 let s=newSpot(countries,()=>.25,'all',false);const store=storage();assert.equal(otherGameResult('spot',s),null);
 const total=s.deck.length;
 for(let i=0;i<total;i++){
  const q=s.deck[i];s=spotAnswer(s,i,i===0?q.choices.find(id=>id!==q.target):q.target);
  if(i<total-1){assert.equal(otherGameResult('spot',s),null);s=spotNext(s,countries);}
 }
 const r=otherGameResult('spot',s,100);assert.equal(r.correct,total-1);assert.equal(r.mistakes,1);
 assert.ok(saveGameResult('a',r,countries,store));assert.ok(saveGameResult('a',{...r,at:200},countries,store));
 assert.deepEqual(readGameResults('a',countries,store),[r]);assert.deepEqual(readGameResults('b',countries,store),[]);
 assert.deepEqual(bestResult([r],'spot'),r);assert.equal(missedCountries([r])[0][1],1);assert.deepEqual(parseGameResults([r],countries),[r]);
 s=spotNext(s,countries);assert.equal(spotAnswered(s),total);assert.equal(otherGameResult('spot',s),null);
 s=spotAnswer(s,0,s.deck[0].target);const partial=spotResult(s,300);assert.equal(partial.total,1);assert.equal(partial.correct,1);assert.notEqual(partial.id,r.id);
 assert.throws(()=>parseGameResults([r,r],countries));clearGameResults('b',store);assert.equal(store.length,0);
});
test('comparison coverage survives export and skips do not affect accuracy',()=>{
 let s=newSpot(countries,()=>.25,'all',false);
 const q=s.deck[0],key=[...q.choices].sort().join(':');
 s=spotAnswer(s,0,q.target);s=spotNext(s,countries);
 s=spotAnswer(s,1,null);
 const record=spotResult(s,100);
 assert.equal(record.total,1);assert.equal(record.correct,1);assert.equal(record.mistakes,0);
 assert.deepEqual(record.pairProgress,{[key]:[q.target]});
 assert.deepEqual(parseGameResults([record],countries),[record]);
});
test('around the world records retries and mistakes by country',()=>{
 let s=newAroundTheWorld(countries,()=>.25),id=s.queue[0];s=aroundTheWorldAnswer(s,id,false);s=aroundTheWorldNext(s,countries);
 while(s.queue.length){s=aroundTheWorldAnswer(s,s.queue[0],true);s=aroundTheWorldNext(s,countries);}
 const r=otherGameResult('aroundtheworld',s,100);assert.equal(r.total,195);assert.equal(r.mistakes,1);assert.deepEqual(r.missed,{[id]:1});assert.equal(r.group,'World · type');
});
test('population reference covers every shipped country with a dated count',async()=>{
 const data=JSON.parse(await readFile(new URL('../src/country-population.json',import.meta.url)));
 assert.equal(Object.keys(data).length,countries.length);for(const c of countries){assert.ok(data[c.id]?.value>0,c.id);assert.ok(Number.isInteger(data[c.id].year));}
});

test('regional personal bests are independent of world records',()=>{
 let s=newAroundTheWorld(countries,()=>.25,'Europe');while(s.queue.length){s=aroundTheWorldAnswer(s,s.queue[0],true);s=aroundTheWorldNext(s,countries);}
 const r=otherGameResult('aroundtheworld',s,100);assert.equal(r.total,44);assert.equal(r.group,'Europe · type');assert.equal(bestResult([r],'aroundtheworld','World · type'),null);
});
