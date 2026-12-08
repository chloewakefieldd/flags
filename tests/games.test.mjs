import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {flagPairs,newSpot,spotRound,spotScore,spotAnswer,spotNext,newConquest,conquestAnswer,conquestNext,validGame,readGame,writeGame,clearGames} from '../src/engine/games.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
test('spot has ten distinct valid pairs, one answer per round and a final score',()=>{
 const ids=new Set(countries.map(c=>c.id));
 for(const [a,b,note] of flagPairs){assert.ok(ids.has(a)&&ids.has(b)&&a!==b&&note.length>10);}
 let s=newSpot(countries,()=>.25);
 assert.equal(s.deck.length,10);assert.ok(validGame('spot',s,countries));
 for(let i=0;i<10;i++){
  const round=spotRound(s),picked=i%2?round.choices.find(id=>id!==round.target):round.target;
  s=spotAnswer(s,i,picked);assert.equal(spotAnswer(s,i,picked),s);
  assert.ok(validGame('spot',s,countries));s=spotNext(s);
 }
 assert.equal(spotRound(s),null);assert.equal(spotScore(s),5);
});
test('conquest retries misses, counts countries once and completes all 195',()=>{
 let s=newConquest(countries,()=>.25);const first=s.queue[0];
 s=conquestAnswer(s,first,false);assert.equal(s.misses,1);assert.equal(s.queue.at(-1),first);assert.equal(s.claimed.length,0);
 assert.equal(conquestAnswer(s,first,true),s);s=conquestNext(s);
 while(s.queue.length){s=conquestAnswer(s,s.queue[0],true);assert.ok(validGame('conquer',s,countries));s=conquestNext(s);}
 assert.equal(new Set(s.claimed).size,195);assert.equal(s.misses,1);
});
test('storage restores valid games only for the current reset epoch',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 for(const [kind,state] of [['spot',newSpot(countries)],['conquer',newConquest(countries)]]){
  assert.ok(writeGame(kind,'old',state,storage));assert.deepEqual(readGame(kind,'old',countries,storage),state);
  assert.equal(readGame(kind,'new',countries,storage),null);
  writeGame(kind,'old',{},storage);assert.equal(readGame(kind,'old',countries,storage),null);
 }
 clearGames(storage);assert.equal(data.size,0);
});
