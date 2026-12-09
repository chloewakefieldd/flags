import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {aroundPool,worldRegions,flagPairs,newSpot,spotRound,spotScore,spotAnswered,spotStreaks,spotPool,spotAnswer,spotNext,newAroundTheWorld,aroundTheWorldMode,aroundTheWorldOptions,aroundTheWorldAnswer,aroundTheWorldNext,validGame,readGame,writeGame,clearGames} from '../src/engine/games.js';
const countries=JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url)));
test('similar flags covers every curated pair exactly once per cycle and continues indefinitely',()=>{
 const ids=new Set(countries.map(c=>c.id)),pairKeys=new Set();
 assert.ok(flagPairs.length>=100&&flagPairs.length<=195);
 for(const [a,b,note] of flagPairs){
  const key=[a,b].sort().join(':');
  assert.ok(ids.has(a)&&ids.has(b)&&a!==b&&note.length>10&&!pairKeys.has(key));pairKeys.add(key);
 }
 let s=newSpot(countries,()=>.25,'all',false),last=null;
 for(let cycle=0;cycle<3;cycle++){
  assert.equal(s.deck.length,flagPairs.length);assert.ok(validGame('spot',s,countries));
  const seen=new Set(),runId=s.runId;
  for(let i=0;i<flagPairs.length;i++){
   const round=spotRound(s),key=[...round.choices].sort().join(':');
   assert.ok(!seen.has(key));if(i===0)assert.notEqual(key,last);
   seen.add(key);last=key;
   const index=s.answers.length,picked=spotAnswered(s)%2?round.choices.find(id=>id!==round.target):round.target;
   s=spotAnswer(s,index,picked);assert.equal(spotAnswer(s,index,picked),s);
   assert.ok(validGame('spot',s,countries));s=spotNext(s,countries,()=>.25);
   assert.ok(validGame('spot',s,countries));
  }
  assert.deepEqual(seen,pairKeys);assert.notEqual(s.runId,runId);assert.equal(s.answers.length,0);
  assert.equal(spotAnswered(s),(cycle+1)*flagPairs.length);
  assert.equal(spotScore(s),Math.ceil(spotAnswered(s)/2));
  assert.ok(spotRound(s));
 }
});
test('existing partial comparisons continue into the full catalogue',()=>{
 const fresh=newSpot(countries,()=>.25);
 let s={deck:fresh.deck.slice(0,10),answers:[],review:false,runId:fresh.runId};
 for(let i=0;i<10;i++){s=spotAnswer(s,i,spotRound(s).target);assert.ok(validGame('spot',s,countries));s=spotNext(s,countries,()=>.25);}
 assert.equal(spotAnswered(s),10);assert.equal(spotScore(s),10);assert.equal(s.deck.length,flagPairs.length);
});
test('similar flags difficulty, skip, streaks and delayed retry',()=>{
 assert.ok(spotPool('near').length>5&&spotPool('near').length<spotPool('close').length&&spotPool('close').length<spotPool('all').length);
 let s=newSpot(countries,()=>.25,'near'),first=spotRound(s);
 s=spotAnswer(s,0,first.choices.find(id=>id!==first.target));
 assert.equal(s.deck[5].retry,true);assert.deepEqual(s.deck[5].choices,[...first.choices].reverse());
 assert.ok(validGame('spot',s,countries));
 s=spotNext(s,countries);s=spotAnswer(s,1,spotRound(s).target);
 assert.deepEqual(spotStreaks(s),{streak:1,best:1});
 s=spotNext(s,countries);s=spotAnswer(s,2,null);
 assert.equal(spotAnswered(s),2);assert.equal(spotScore(s),1);
 assert.deepEqual(spotStreaks(s),{streak:0,best:1});assert.ok(validGame('spot',s,countries));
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

test('regional games contain exactly the selected countries and regional distractors, and finish independently',()=>{
 for(const region of worldRegions){
  const pool=aroundPool(countries,region),ids=new Set(pool.map(c=>c.id));let s=newAroundTheWorld(countries,()=>.25,region);
  assert.equal(s.region,region);assert.deepEqual(new Set(s.queue),ids);assert.ok(validGame('aroundtheworld',s,countries));
  s=aroundTheWorldMode(s,'choice',countries,()=>.25);
  while(s.queue.length){assert.ok(s.options.every(id=>ids.has(id)));s=aroundTheWorldAnswer(s,s.queue[0],true,s.queue[0]);assert.ok(validGame('aroundtheworld',s,countries));s=aroundTheWorldNext(s,countries,()=>.25);}
  assert.equal(s.claimed.length,pool.length);assert.ok(validGame('aroundtheworld',s,countries));
  if(region!=='World')assert.equal(validGame('aroundtheworld',{...s,region:'World'},countries),false);
 }
});

import {mapFrame,projectedFrame,mapVerticalStretch,wrapLongitude,markerRadius} from '../src/engine/game-map.js';
test('regional overview cameras include every country reference point without loading-dependent changes',()=>{
 for(const region of worldRegions){const [x,y,w,h]=mapFrame(region);for(const country of aroundPool(countries,region)){const px=wrapLongitude(country.point[0],x+w/2);assert.ok(px>=x&&px<=x+w&&country.point[1]>=y&&country.point[1]<=y+h,region+': '+country.id);}}
 assert.ok(mapFrame('Europe')[2]<120,'Europe does not extend to Pacific Russia');
});
test('only missing outlines need fallback markers, at stable screen size',()=>{
 const normal='M0,0 5,0 5,5 0,5Z',tiny='M0,0 0.1,0 0.1,0.1 0,0.1Z';
 assert.equal(markerRadius(normal,1),0);
 assert.equal(markerRadius(undefined,1),0);
 assert.equal(markerRadius(tiny,2),0);
 assert.equal(markerRadius('',4)*4,2.2);
 assert.equal(markerRadius(tiny,30),0);
 assert.equal(markerRadius('',0),0);
});

test('wide maps use controlled vertical enlargement while tall maps retain their proportions',()=>{
 const expected={World:1.38,Asia:1.28,Europe:1.34,'North America':1.25,Oceania:1.2};
 for(const region of worldRegions){const original=mapFrame(region),projection=projectedFrame(region),stretch=expected[region]??1;assert.equal(mapVerticalStretch(region),stretch);assert.deepEqual(projection.slice(0,3),original.slice(0,3));assert.ok(Math.abs(projection[3]/original[3]-stretch)<1e-6);}
});

test('regional framing uses compact but safe reference-point padding',()=>{
 for(const region of worldRegions){const [x,y,w,h]=mapFrame(region);for(const c of aroundPool(countries,region)){const px=wrapLongitude(c.point[0],x+w/2);if(region==='World')continue;assert.ok(Math.min(px-x,x+w-px,c.point[1]-y,y+h-c.point[1])>=1,region+': '+c.id+' has room for its marker');}}
});

test('map appearance is valid independently of progress and remains backwards compatible',()=>{
 const s=newAroundTheWorld(countries,()=>.25,'Europe');assert.equal(s.mapStyle,'nasa');
 const {mapStyle,...old}=s;assert.ok(validGame('aroundtheworld',old,countries));
 assert.ok(validGame('aroundtheworld',{...s,mapStyle:'flat'},countries));
 assert.equal(validGame('aroundtheworld',{...s,mapStyle:'invalid'},countries),false);
 const answer=aroundTheWorldAnswer({...s,mapStyle:'nasa'},s.queue[0],true);assert.equal(answer.mapStyle,'nasa');assert.equal(aroundTheWorldNext(answer,countries).mapStyle,'nasa');
});
