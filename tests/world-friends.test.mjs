import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newRoom,connect,disconnect,command,tick,viewFor,nextDeadline} from '../src/engine/multiplayer.js';
import {worldColours,worldLifetime} from '../src/engine/world-friends.js';
const countries=JSON.parse(readFileSync(new URL('../src/countries.json',import.meta.url)));
function make(play='coop',seconds=0,region='Oceania'){
 const r=newRoom('ABC234',{id:'a',token:'a',name:'A'},0,'world');
 connect(r,{id:'a',token:'a'},0);connect(r,{id:'b',token:'b',name:'B'},0);
 send(r,'a',{type:'settings',settings:{...r.settings,play,seconds,region}},0);
 send(r,'a',{type:'start'},0);return r;
}
function send(r,id,m,now=0){return command(r,id,m,now,countries,()=>.5,()=> 'world-game');}
function answer(r,id,correct,now=0){const v=viewFor(r,id,now);send(r,id,{type:'answer',game:v.game,index:v.index,answer:correct?v.question.target:null},now);}
test('cooperative players receive different questions, skip reveals and retries, progress is shared',()=>{
 const r=make();const a=viewFor(r,'a',0),b=viewFor(r,'b',0);assert.notEqual(a.question.target,b.question.target);
 assert.equal(a.deadline,undefined);answer(r,'a',false);assert.equal(viewFor(r,'a',0).reveal.target,a.question.target);assert.ok(r.game.queue.includes(a.question.target));
 answer(r,'b',true);assert.equal(viewFor(r,'a',0).claims[b.question.target],'b');tick(r,3000);
 assert.notEqual(viewFor(r,'a',3000).question.target,viewFor(r,'b',3000).question.target);
 connect(r,{id:'c',token:'c',name:'C'},3001);assert.ok(viewFor(r,'c',3001).question);
});
test('competitive first correct wins, no retry, neutral countries attempted exactly once',()=>{
 const r=make('competitive');const target=viewFor(r,'a',0).question.target;assert.equal(viewFor(r,'b',0).question.target,target);
 answer(r,'a',false);assert.throws(()=>answer(r,'a',true));answer(r,'b',true);assert.equal(viewFor(r,'a',0).claims[target],'b');
 assert.throws(()=>answer(r,'b',true));tick(r,3000);const next=viewFor(r,'a',3000).question.target;assert.notEqual(next,target);answer(r,'a',false,3000);answer(r,'b',false,3000);assert.equal(r.game.claims[next],undefined);
 tick(r,6000);assert.equal(r.game.attempted.length,2);assert.throws(()=>connect(r,{id:'c',token:'c',name:'C'},6000));
 let now=6000;while(r.phase==='world'){answer(r,'a',false,now);answer(r,'b',false,now);now+=3000;tick(r,now);}
 assert.equal(new Set(r.game.attempted).size,r.game.pool.length);assert.equal(viewFor(r,'a',now).unclaimed.length,r.game.pool.length-1);
});
test('timed competitive room pauses when empty, resumes original identities and expires after seven days',()=>{
 const r=make('competitive',10);disconnect(r,'a',1000);disconnect(r,'b',2000);assert.equal(nextDeadline(r),2000+worldLifetime);tick(r,50000);assert.equal(r.game.stage,'question');
 connect(r,{id:'new',token:'a'},50000);assert.equal(viewFor(r,'a',50000).deadline,58000);tick(r,58000);assert.equal(r.game.stage,'reveal');
 disconnect(r,'a',59000);assert.equal(tick(r,59000+worldLifetime),false);
});
test('cooperative final country can be shared, and only one player receives credit',()=>{
 const r=make();let now=0;while(r.game.queue.length>1){answer(r,'a',true,now);now+=3000;tick(r,now);}
 const a=viewFor(r,'a',now),b=viewFor(r,'b',now);assert.equal(a.question.target,b.question.target);
 answer(r,'a',true,now);assert.throws(()=>answer(r,'b',true,now));tick(r,now+3000);assert.equal(r.phase,'results');assert.equal(Object.keys(r.game.claims).length,r.game.pool.length);
});
test('32 distinct colours, no duplicate colour, host can end early',()=>{
 const r=newRoom('ABC234',{id:'a',token:'a',name:'A'},0,'world');connect(r,{id:'a',token:'a'},0);
 for(let i=1;i<32;i++)connect(r,{id:'p'+i,token:'t'+i,name:'P'+i},0);
 assert.equal(new Set(r.players.map(p=>p.colour)).size,32);assert.equal(worldColours.length,32);
 assert.throws(()=>send(r,'a',{type:'colour',colour:r.players[1].colour}));send(r,'a',{type:'start'});send(r,'a',{type:'abort'});assert.equal(r.phase,'results');
});
