import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {flagPairs,newSpot,spotRound,spotScore,spotAnswer,spotNext,newAroundTheWorld,aroundTheWorldMode,aroundTheWorldOptions,aroundTheWorldAnswer,aroundTheWorldNext,validGame,readGame,writeGame,clearGames} from '../src/engine/games.js';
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
test('around the world retries misses, counts countries once and completes all 195',()=>{
 let s=newAroundTheWorld(countries,()=>.25);const first=s.queue[0];
 s=aroundTheWorldAnswer(s,first,false);assert.equal(s.misses,1);assert.equal(s.queue.at(-1),first);assert.equal(s.claimed.length,0);
 assert.equal(aroundTheWorldAnswer(s,first,true),s);s=aroundTheWorldNext(s);
 while(s.queue.length){s=aroundTheWorldAnswer(s,s.queue[0],true);assert.ok(validGame('aroundtheworld',s,countries));s=aroundTheWorldNext(s);}
 assert.equal(new Set(s.claimed).size,195);assert.equal(s.misses,1);
});
test('storage restores valid games only for the current reset epoch',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 for(const [kind,state] of [['spot',newSpot(countries)],['aroundtheworld',newAroundTheWorld(countries)]]){
  assert.ok(writeGame(kind,'old',state,storage));assert.deepEqual(readGame(kind,'old',countries,storage),state);
  assert.equal(readGame(kind,'new',countries,storage),null);
  writeGame(kind,'old',{},storage);assert.equal(readGame(kind,'old',countries,storage),null);
 }
 clearGames(storage);assert.equal(data.size,0);
});

test('around the world choice options are distinct and persist across mode switches and rounds',()=>{
 let state=newAroundTheWorld(countries,()=>.25);
 const id=state.queue[0];
 for(const country of countries){
  const options=aroundTheWorldOptions(country.id,countries,()=>.25);
  assert.equal(new Set(options).size,4);
  assert.ok(options.includes(country.id));
 }
 state=aroundTheWorldMode(state,'choice',countries,()=>.25);
 assert.equal(state.queue[0],id);
 assert.ok(validGame('aroundtheworld',state,countries));
 const options=state.options;
 state=aroundTheWorldMode(state,'type',countries);
 state=aroundTheWorldMode(state,'choice',countries);
 assert.deepEqual(state.options,options);
 state=aroundTheWorldAnswer(state,id,true,id);
 assert.ok(validGame('aroundtheworld',state,countries));
 assert.equal(aroundTheWorldMode(state,'type',countries),state);
 state=aroundTheWorldNext(state,countries,()=>.25);
 assert.equal(state.claimed.length,1);
 assert.ok(state.options.includes(state.queue[0]));
 assert.ok(validGame('aroundtheworld',state,countries));
 const old={queue:state.queue,claimed:state.claimed,misses:state.misses,result:null};
 assert.ok(validGame('aroundtheworld',old,countries),'existing saved around the world remains compatible');
});

test('compact world view keeps every shipped country outline and representative point vertically visible',async()=>{
 for(const country of countries){
  const path=JSON.parse(await readFile(new URL('../public/geography/'+country.id+'.json',import.meta.url),'utf8'));
  for(const match of path.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)){
   const y=Number(match[2]);assert.ok(y>=0&&y<=156,country.name+' outline y='+y);
  }
  assert.ok(country.point[1]>=0&&country.point[1]<=156,country.name+' representative point');
 }
});


test('renamed game migrates legacy saves without losing queue, options or results',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const oldKey='flags-game-conquer-v1',key='flags-game-aroundtheworld-v1';
 let state=aroundTheWorldMode(newAroundTheWorld(countries,()=>.25),'choice',countries,()=>.25);
 state=aroundTheWorldAnswer(state,state.queue[0],true,state.queue[0]);
 data.set(oldKey,JSON.stringify({epoch:'current',state}));
 assert.deepEqual(readGame('aroundtheworld','current',countries,storage),state);
 assert.equal(data.has(oldKey),false);
 assert.deepEqual(JSON.parse(data.get(key)).state,state);
 // A current save wins over an old tab's legacy copy.
 data.set(oldKey,JSON.stringify({epoch:'current',state:newAroundTheWorld(countries)}));
 assert.deepEqual(readGame('aroundtheworld','current',countries,storage),state);
 clearGames(storage);assert.equal(data.size,0);
 data.set(oldKey,JSON.stringify({epoch:'old',state}));
 assert.equal(readGame('aroundtheworld','current',countries,storage),null);
 assert.equal(data.has(key),false);
 const blocked={...storage,setItem:()=>{throw Error('quota');}};
 assert.deepEqual(readGame('aroundtheworld','old',countries,blocked),state);
 assert.equal(data.has(oldKey),true,'failed migration retains original data');
});
