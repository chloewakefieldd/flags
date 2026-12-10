// Integration smoke test against a running local Wrangler instance.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../ci/worker-tools/package.json',import.meta.url));
const WebSocket=require('ws');
const base=process.env.MULTIPLAYER_TEST_URL??'http://127.0.0.1:8787';
const origin=process.env.MULTIPLAYER_TEST_ORIGIN??'http://127.0.0.1:5173';
const sockets=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function open(code,name,token=randomUUID(),avatar='mint.happy.cat.ears'){
  const ws=new WebSocket(base.replace(/^http/,'ws')+'/rooms/'+code+'?'+new URLSearchParams({name,token,avatar}),{origin});
  sockets.push(ws);
  const messages=[];
  ws.on('message',m=>messages.push(JSON.parse(m.toString())));
  ws.on('error',()=>{});
  return {ws,token,messages,send(m){ws.send(JSON.stringify(m));},async wait(predicate,timeout=15000){
    const end=Date.now()+timeout;
    while(Date.now()<end){const found=messages.findLast(predicate);if(found)return found;await sleep(25);}
    throw Error('Timed out waiting for state: '+JSON.stringify(messages.slice(-2)));
  }};
}
const state=(client,predicate)=>client.wait(m=>m.type==='state'&&predicate(m.view)).then(m=>m.view);
async function smoke(){
  const response=await fetch(base+'/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Host',avatar:'rose.wink.grin.glasses'})});
  assert.equal(response.status,201);
  const {code,token}=await response.json();
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  const host=open(code,'Host',token);
  const first=await state(host,v=>v.phase==='lobby');
  const guest=open(code,'Guest');
  const second=await state(guest,v=>v.players.length===2);
  assert.equal(first.self,second.host);
  assert.equal(second.players.find(p=>p.id===first.self).avatar,'rose.wink.grin.glasses');
  assert.equal(second.players.find(p=>p.id===second.self).avatar,'mint.happy.cat.ears');
  await state(host,v=>v.canStart);
  host.send({type:'settings',settings:{...first.settings,seconds:5,length:'10',clue:'flag'}});
  await state(guest,v=>v.settings.seconds===5);
  host.send({type:'start'});
  const [countdown,guestCountdown]=await Promise.all([state(host,v=>v.phase==='countdown'&&v.index===0),state(guest,v=>v.phase==='countdown'&&v.index===0)]);
  assert.equal(countdown.deadline,guestCountdown.deadline,'players share the same countdown deadline');
  assert.ok(countdown.deadline-countdown.now>2500&&countdown.deadline-countdown.now<=3000,'real three-second countdown');
  assert.equal(countdown.question,undefined,'no question leaks during countdown');
  host.send({type:'answer',game:countdown.game,index:0,answer:null});
  assert.match((await host.wait(m=>m.type==='error')).message,/question has ended/i,'early answer rejected');
  const q=await state(host,v=>v.phase==='question'&&v.index===0);
  const other=await state(guest,v=>v.phase==='question'&&v.index===0);
  assert.ok(q.now>=countdown.deadline,'real alarm never opens a question before its deadline');
  assert.equal(q.deadline,other.deadline,'players share the question deadline');
  assert.equal(q.question.target,other.question.target);
  const forbidden=await fetch(base+'/__qa/countdown/'+code+'/0',{method:'POST',headers:{Origin:origin}});
  assert.equal(forbidden.status,404,'production Worker must not expose test clock controls');
  assert.equal(q.rankings,undefined);assert.equal(q.review,undefined);
  const late=open(code,'Late');
  assert.equal((await late.wait(m=>m.type==='error')).fatal,true);
  host.send({type:'answer',game:q.game,index:q.index,answer:q.question.target});
  await state(host,v=>v.submitted===true);
  guest.send({type:'answer',game:other.game,index:other.index,answer:null});
  await state(host,v=>v.phase==='countdown'&&v.index===1);
  host.ws.close();
  await state(guest,v=>v.host===second.self);
  const resumed=open(code,'Host',token);
  const restored=await state(resumed,v=>v.self===first.self);
  assert.equal(restored.host,second.self);
  assert.equal(restored.players.find(p=>p.id===first.self).avatar,'rose.wink.grin.glasses');
  const unanswered=await state(guest,v=>v.phase==='question'&&v.index===1);
  const expired=await state(guest,v=>v.phase==='countdown'&&v.index===2);
  assert.ok(expired.now>=unanswered.deadline,'real unanswered question expires only at its deadline');
  guest.send({type:'abort'});
  await state(guest,v=>v.phase==='lobby');
  console.log('Worker smoke passed: room, sync, answer lock, late join, reconnect, host migration, timer and abort.');
  host.ws.terminate();guest.ws.close();resumed.ws.close();
}
async function loadTest(){
  const response=await fetch(base+'/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Load Host'})});
  assert.equal(response.status,201);
  const load=await response.json(), leader=open(load.code,'Load Host',load.token);
  const initial=await state(leader,v=>v.phase==='lobby');
  const clients=[leader,...Array.from({length:31},(_,i)=>open(load.code,'Player '+(i+2)))];
  await Promise.all(clients.map(c=>state(c,v=>v.players.length===32)));
  const overflow=open(load.code,'Overflow');assert.match((await overflow.wait(m=>m.type==='error')).message,/full/i);
  leader.send({type:'settings',settings:{...initial.settings,seconds:20,length:'10',clue:'mixed'}});
  await state(leader,v=>v.settings.clue==='mixed');leader.send({type:'start'});
  for(let i=0;i<10;i++){
    const views=await Promise.all(clients.map(c=>state(c,v=>v.phase==='question'&&v.index===i)));
    assert.ok(views.every(v=>v.question.target===views[0].question.target&&!v.rankings&&!v.review));
    clients.forEach((c,j)=>c.send({type:'answer',game:views[j].game,index:i,answer:views[j].question.target}));
  }
  const finals=await Promise.all(clients.map(c=>state(c,v=>v.phase==='results')));
  assert.ok(finals.every(v=>v.rankings.every(p=>typeof p.avatar==='string')));
  assert.ok(finals.every(v=>v.rankings.length===32&&v.rankings.every(p=>p.correct===10)&&v.review.length===10));
  clients.forEach(c=>c.send({type:'return'}));
  await state(leader,v=>v.phase==='lobby'&&v.canStart&&v.players.length===32&&v.players.every(p=>p.returned));
  clients.forEach(c=>c.send({type:'leave'}));
  console.log('32-player complete game passed: 320 simultaneous-round answers, capacity, final rankings, individual reviews and reusable room.');
}
try{
  // Separate rooms, real timers and all original assertions. Neither room
  // depends on the other. Keep both running until they settle, even on failure.
  const outcomes=await Promise.allSettled([smoke(),loadTest(),worldSmoke()]);
  const errors=outcomes.filter(r=>r.status==='rejected').map(r=>r.reason);
  if(errors.length)throw new AggregateError(errors,'Worker integration failed');
}finally{for(const socket of sockets)socket.terminate();}

async function worldSmoke(){
 const response=await fetch(base+'/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'World host',kind:'world'})});
 assert.equal(response.status,201);const {code,token}=await response.json();
 const host=open(code,'World host',token);
 const initial=await state(host,v=>v.kind==='world'&&v.host===v.self);
 const guest=open(code,'World guest');
 const lobby=await state(host,v=>v.kind==='world'&&v.canStart);assert.equal(lobby.host,initial.self);await state(guest,v=>v.kind==='world');
 host.send({type:'settings',settings:{...lobby.settings,region:'Oceania',play:'coop',mode:'choice'}});
 await state(guest,v=>v.settings.region==='Oceania');host.send({type:'start'});
 const [a,b]=await Promise.all([state(host,v=>v.phase==='world'&&v.question),state(guest,v=>v.phase==='world'&&v.question)]);
 assert.notEqual(a.question.target,b.question.target);
 host.send({type:'answer',game:a.game,index:a.index,answer:a.question.target});
 await state(guest,v=>v.claims?.[a.question.target]===a.self);
 host.send({type:'abort'});await Promise.all([state(host,v=>v.phase==='results'),state(guest,v=>v.phase==='results')]);
 host.send({type:'return'});guest.send({type:'return'});
 await state(host,v=>v.phase==='lobby'&&v.canStart&&v.settings.region==='Oceania');
 host.send({type:'settings',settings:{...lobby.settings,region:'Oceania',play:'competitive',mode:'choice',seconds:0}});
 await state(guest,v=>v.settings.play==='competitive');host.send({type:'start'});
 const [c,d]=await Promise.all([state(host,v=>v.phase==='world'&&v.game!==a.game&&v.question),state(guest,v=>v.phase==='world'&&v.game!==a.game&&v.question)]);
 assert.equal(c.question.target,d.question.target);
 guest.send({type:'answer',game:d.game,index:d.index,answer:d.question.target});
 await state(host,v=>v.reveal?.winner===d.self&&v.claims[d.question.target]===d.self);
 host.send({type:'abort'});await state(guest,v=>v.phase==='results'&&v.game===d.game);
 host.ws.close();guest.ws.close();
 console.log('World friends smoke passed: cooperative assignments, shared claims, rematch, competitive race and early results.');
}
