import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normaliseAvatar,defaultAvatar,avatarColours,avatarEyes,avatarMouths} from '../src/engine/avatar.js';
import {newRoom,connect,disconnect,command,tick,viewFor,rankings,makeDeck,defaultMultiplayerSettings,nextDeadline} from '../src/engine/multiplayer.js';
const countries=JSON.parse(readFileSync(new URL('../src/countries.json',import.meta.url)));
const make=()=>{const room=newRoom('ABC234',{id:'a',token:'token-a',name:'A'},0);connect(room,{id:'a',token:'token-a'},0);connect(room,{id:'b',token:'token-b',name:'B'},0);return room;};
const send=(r,id,m,now=0)=>command(r,id,m,now,countries,Math.random,()=> 'game');
test('deck reuses quiz engine and visits each country once',()=>{
  const deck=makeDeck(countries,{...defaultMultiplayerSettings,clue:'mixed',length:'all'});
  assert.equal(deck.length,195);assert.equal(new Set(deck.map(q=>q.target)).size,195);
  assert.ok(deck.every(q=>q.choices.length===4&&q.choices.includes(q.target)));
});
test('host controls settings and start, round locks and skips',()=>{
  const r=make();assert.throws(()=>send(r,'b',{type:'start'}));
  send(r,'a',{type:'settings',settings:{...r.settings,length:'10',seconds:5}});
  send(r,'a',{type:'start'});assert.equal(r.phase,'countdown');assert.equal(nextDeadline(r),3000);
  tick(r,2999);assert.equal(r.phase,'countdown','one millisecond before the deadline remains in countdown');
  assert.throws(()=>send(r,'a',{type:'answer',game:'game',index:0,answer:null},2999));
  tick(r,3000);const target=r.game.deck[0].target;
  const v=viewFor(r,'b',3000);assert.equal(v.question.target,target);assert.equal(v.rankings,undefined);assert.equal(v.review,undefined);assert.equal(v.game,'game');
  assert.throws(()=>send(r,'b',{type:'answer',game:'old',index:0,answer:target},3200));
  send(r,'a',{type:'answer',game:'game',index:0,answer:target},3200);
  assert.throws(()=>send(r,'a',{type:'answer',game:'game',index:0,answer:null},3300));
  send(r,'b',{type:'answer',game:'game',index:0,answer:null},3400);
  assert.equal(r.phase,'countdown');assert.equal(r.game.index,1);
  assert.equal(r.game.answers.a[0].time,200);
  tick(r,6399);assert.equal(r.phase,'countdown');
  tick(r,6400);assert.equal(r.phase,'question');
  tick(r,11399);assert.equal(r.game.index,1);
  tick(r,11400);assert.equal(r.game.index,2);
});
test('reconnection, host transfer, capacity and expiry',()=>{
  const r=make();
  for(let i=0;i<30;i++)connect(r,{id:'p'+i,token:'t'+i,name:'P'+i},0);
  assert.throws(()=>connect(r,{id:'extra',token:'extra',name:'Extra'},0));
  send(r,'a',{type:'start'});tick(r,3000);disconnect(r,'a',3100);
  assert.equal(r.host,'b');
  assert.equal(connect(r,{id:'new',token:'token-a'},3200),'a');
  assert.throws(()=>connect(r,{id:'extra',token:'extra',name:'Extra'},3200));
  send(r,'a',{type:'answer',game:'game',index:0,answer:r.game.deck[0].target},3300);
  for(const p of r.players)disconnect(r,p.id,4000);
  assert.equal(tick(r,904000),false);
});
test('accuracy beats speed, only correct answer time counts, joint ranks and leavers',()=>{
  const r=make();connect(r,{id:'c',token:'token-c',name:'C'},0);
  send(r,'a',{type:'start'});
  r.game.answers.a={0:{correct:true,time:1000},1:{correct:true,time:1000}};
  r.game.answers.b={0:{correct:true,time:1},1:{correct:false,time:1}};
  r.game.answers.c={0:{correct:true,time:2000},1:{correct:true,time:0}};
  disconnect(r,'c',0,true);
  assert.deepEqual(rankings(r).map(p=>[p.id,p.rank,p.left]),[['a',1,false],['c',1,true],['b',3,false]]);
});

test('final review is private and rematches preserve the room code',()=>{
  const r=make();send(r,'a',{type:'settings',settings:{...r.settings,length:'10',seconds:5}});
  send(r,'a',{type:'start'});
  let now=0;
  for(let i=0;i<10;i++){
    now+=3000;tick(r,now);
    const answer=r.game.deck[i].target;
    send(r,'a',{type:'answer',game:'game',index:i,answer},now+100);
    send(r,'b',{type:'answer',game:'game',index:i,answer:null},now+200);now+=200;
  }
  assert.equal(r.phase,'results');assert.equal(viewFor(r,'a',now).review.length,10);
  assert.equal(viewFor(r,'b',now).review[0].response.answer,null);
  send(r,'a',{type:'return'},now);assert.equal(viewFor(r,'a',now).phase,'lobby');assert.equal(viewFor(r,'b',now).phase,'results');
  assert.throws(()=>send(r,'a',{type:'start'},now));
  send(r,'b',{type:'return'},now);assert.equal(r.phase,'lobby');assert.equal(r.game,null);assert.equal(r.code,'ABC234');
  send(r,'a',{type:'start'},now);assert.equal(r.phase,'countdown');
  send(r,'a',{type:'abort'},now);assert.equal(r.phase,'lobby');
});
test('kicked session cannot reconnect and only hosts may kick',()=>{
  const r=make();
  assert.throws(()=>send(r,'b',{type:'kick',id:'a'}));
  send(r,'a',{type:'kick',id:'b'});
  assert.throws(()=>connect(r,{id:'new',token:'token-b',name:'B'},0));
  assert.equal(viewFor(r,'b',0),null);
});

test('avatar choices are validated, retained across reconnects, and shared without tokens',()=>{
  for(const colour of Object.keys(avatarColours))for(const eyes of avatarEyes)for(const mouth of avatarMouths){const avatar=[colour,eyes,mouth].join('.');assert.equal(normaliseAvatar(avatar),avatar);}
  for(const invalid of [null,{},'__proto__.dot.smile','rose.invalid.smile','<svg>.dot.smile','rose.dot.smile.extra'])assert.equal(normaliseAvatar(invalid),defaultAvatar);
  const room=newRoom('ABC234',{id:'a',token:'token-a',name:'A',avatar:'rose.wink.grin'},0);
  connect(room,{id:'a',token:'token-a'},0);connect(room,{id:'b',token:'token-b',name:'B',avatar:'invalid'},0);
  const players=viewFor(room,'b',0).players;
  assert.equal(players.find(p=>p.id==='a').avatar,'rose.wink.grin');assert.equal(players.find(p=>p.id==='b').avatar,defaultAvatar);
  assert.ok(players.every(p=>!Object.hasOwn(p,'token')));
  disconnect(room,'a',1);connect(room,{id:'other',token:'token-a',avatar:'mint.dot.smile'},2);
  assert.equal(viewFor(room,'b',2).players.find(p=>p.id==='a').avatar,'rose.wink.grin');
});
test('a reconnected player can see only their own locked answer',()=>{
  const r=make();send(r,'a',{type:'start'});tick(r,3000);
  const answer=r.game.deck[0].target;send(r,'a',{type:'answer',game:'game',index:0,answer},3100);
  assert.equal(viewFor(r,'a',3100).ownAnswer,answer);assert.equal(viewFor(r,'b',3100).ownAnswer,undefined);
  assert.equal(viewFor(r,'a',3100).rankings,undefined);
});

test('optional avatar accessories preserve old profiles and reject arbitrary input',()=>{
 for(const option of ['glasses','stars','crown','ears'])assert.equal(normaliseAvatar('rose.wink.grin.'+option),'rose.wink.grin.'+option);
 assert.equal(normaliseAvatar('rose.wink.grin.none'),'rose.wink.grin');
 assert.equal(normaliseAvatar('rose.wink.grin.script'),defaultAvatar);
});
