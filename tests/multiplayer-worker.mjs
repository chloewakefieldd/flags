// Integration smoke test against a running local Wrangler instance.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import WebSocket from 'ws';
const base=process.env.MULTIPLAYER_TEST_URL??'http://127.0.0.1:8787';
const origin='http://127.0.0.1:5173';
const sockets=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function open(code,name,token=randomUUID()){
  const ws=new WebSocket(base.replace(/^http/,'ws')+'/rooms/'+code+'?'+new URLSearchParams({name,token}),{origin});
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
try{
  let response=await fetch(base+'/rooms',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Host'})});
  assert.equal(response.status,201);
  const {code,token}=await response.json();
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  const host=open(code,'Host',token);
  const first=await state(host,v=>v.phase==='lobby');
  const guest=open(code,'Guest');
  const second=await state(guest,v=>v.players.length===2);
  assert.equal(first.self,second.host);
  await state(host,v=>v.canStart);
  host.send({type:'settings',settings:{...first.settings,seconds:5,length:'10',clue:'flag'}});
  await state(guest,v=>v.settings.seconds===5);
  host.send({type:'start'});
  const q=await state(host,v=>v.phase==='question'&&v.index===0);
  const other=await state(guest,v=>v.phase==='question'&&v.index===0);
  assert.equal(q.question.target,other.question.target);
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
  await state(guest,v=>v.phase==='question'&&v.index===1);
  await state(guest,v=>v.phase==='countdown'&&v.index===2);
  guest.send({type:'abort'});
  await state(guest,v=>v.phase==='lobby');
  console.log('Worker smoke passed: room, sync, answer lock, late join, reconnect, host migration, timer and abort.');
}finally{for(const socket of sockets)socket.terminate();}
