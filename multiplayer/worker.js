import countries from '../src/countries.json';
import {DurableObject} from 'cloudflare:workers';
import {newRoom,connect,disconnect,command,tick,nextDeadline,viewFor,displayName} from '../src/engine/multiplayer.js';

import {normaliseAvatar} from '../src/engine/avatar.js';

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tokenPattern=/^[a-zA-Z0-9_-]{32,128}$/;
const json=(value,status=200)=>Response.json(value,{status});
function rejectSocket(message){
  const [client,server]=Object.values(new WebSocketPair());
  server.accept();server.send(JSON.stringify({type:'error',message,fatal:true}));server.close(4003,'Cannot join room');
  return new Response(null,{status:101,webSocket:client});
}
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%alphabet.length]).join('');
const cors=(response,origin)=>{const headers=new Headers(response.headers);headers.set('Access-Control-Allow-Origin',origin);headers.set('Vary','Origin');headers.set('Access-Control-Allow-Methods','POST, OPTIONS');headers.set('Access-Control-Allow-Headers','Content-Type');return new Response(response.body,{status:response.status,headers});};
export default {
  async fetch(request,env){
    if(request.method==='GET'&&new URL(request.url).pathname==='/health')return Response.json({status:'ok',service:'flags-multiplayer',protocol:1,revision:5},{headers:{'Cache-Control':'no-store'}});
    const origin=request.headers.get('Origin');
    const allowed=new Set((env.ALLOWED_ORIGINS||'https://flags.chloewakefield.co.uk').split(','));
    if(!allowed.has(origin))return json({error:'Origin not allowed.'},403);
    const url=new URL(request.url);
    if(request.method==='OPTIONS')return cors(new Response(null,{status:204}),origin);
    const ip=request.headers.get('CF-Connecting-IP')??'local';
    if(url.pathname==='/rooms'&&request.method==='POST'){
      if(!(await env.CREATE_LIMIT.limit({key:ip})).success)return cors(json({error:'Too many rooms. Try again in a minute.'},429),origin);
      try{
        if(+(request.headers.get('content-length')||0)>4096)return cors(json({error:'Request too large.'},413),origin);
        const body=await request.text();
        if(body.length>4096)return cors(json({error:'Request too large.'},413),origin);
        const profile=JSON.parse(body),name=displayName(profile.name),avatar=normaliseAvatar(profile.avatar);
        for(let i=0;i<5;i++){
          const roomCode=code(),token=crypto.randomUUID();
          const stub=env.ROOMS.get(env.ROOMS.idFromName(roomCode));
          const result=await stub.fetch('https://room/create',{method:'POST',body:JSON.stringify({code:roomCode,token,name,avatar,kind:profile.kind==='world'?'world':'quiz',id:crypto.randomUUID()})});
          if(result.status===409)continue;
          return cors(result,origin);
        }
        return cors(json({error:'Could not allocate a room.'},503),origin);
      }catch(e){return cors(json({error:'Could not create room.'},400),origin);}
    }
    const match=url.pathname.match(/^\/rooms\/([A-HJ-NP-Z2-9]{6})$/);
    if(match&&request.headers.get('Upgrade')?.toLowerCase()==='websocket'){
      if(!(await env.JOIN_LIMIT.limit({key:ip})).success)return rejectSocket('Too many connection attempts. Try again in a minute.');
      return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
    }
    return cors(json({error:'Not found.'},404),origin);
  }
};

export class QuizRoom extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.room=null;
    ctx.blockConcurrencyWhile(async()=>{this.room=await ctx.storage.get('room')??null;});
  }
  // Clock and alarm scheduling are runtime boundaries. Production always
  // uses the wall clock and the game's actual deadline.
  now(){return Date.now();}
  alarmDeadline(){return nextDeadline(this.room);}
  // Serialize state-changing events, including alarms, across storage awaits.
  async run(fn){return this.ctx.blockConcurrencyWhile(fn);}
  async persist(){
    if(!this.room){await this.ctx.storage.deleteAlarm();await this.ctx.storage.deleteAll();return;}
    const deadline=this.alarmDeadline();
    // Store state and its next alarm atomically: a crash must not strand a room.
    await this.ctx.storage.transaction(async txn=>{
      await txn.put('room',this.room);
      if(deadline===null)await txn.deleteAlarm();else await txn.setAlarm(deadline);
    });
  }
  broadcast(){
    for(const socket of this.ctx.getWebSockets()){
      const id=socket.deserializeAttachment()?.id;
      const view=viewFor(this.room,id,this.now());
      try{if(view)socket.send(JSON.stringify({type:'state',view}));else socket.close(4003,'Removed from room');}catch{}
    }
  }
  async advance(now){
    if(this.room&&!tick(this.room,now)){
      for(const socket of this.ctx.getWebSockets())try{socket.close(4004,'Room expired');}catch{}
      this.room=null;await this.persist();
    }
  }
  async fetch(request){return this.run(async()=>{
    const now=this.now();
    await this.advance(now);
    if(new URL(request.url).pathname==='/create'&&request.method==='POST'){
      if(this.room)return json({error:'Room exists.'},409);
      const {code,token,name,avatar,id,kind}=await request.json();
      this.room=newRoom(code,{token,name,avatar,id},now,kind);await this.persist();return json({code,token},201);
    }
    if(!this.room)return rejectSocket('Room not found or expired.');
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({error:'WebSocket required.'},426);
    const url=new URL(request.url),token=url.searchParams.get('token');
    if(!tokenPattern.test(token??''))return json({error:'Invalid session.'},400);
    let id;
    try{id=connect(this.room,{token,name:url.searchParams.get('name'),avatar:url.searchParams.get('avatar'),id:crypto.randomUUID()},now);}
    catch(e){
      return rejectSocket(e.message);
    }
    const [client,server]=Object.values(new WebSocketPair());
    for(const previous of this.ctx.getWebSockets(id))try{previous.close(4001,'Reconnected elsewhere');}catch{}
    this.ctx.acceptWebSocket(server,[id]);server.serializeAttachment({id});
    await this.persist();this.broadcast();
    return new Response(null,{status:101,webSocket:client});
  });}
  async webSocketMessage(socket,message){return this.run(async()=>{
    const now=this.now();
    const attachment=socket.deserializeAttachment();
    if(!attachment?.id)return;
    const windowStart=attachment.windowStart??now;
    const count=now-windowStart>=10000?1:(attachment.count??0)+1;
    socket.serializeAttachment({...attachment,windowStart:now-windowStart>=10000?now:windowStart,count});
    if(count>30){socket.close(4008,'Too many messages');return;}
    const previousPhase=this.room?.phase,previousIndex=this.room?.game?.index,previousDeadline=this.room?.game?.deadline,previousSerial=this.room?.game?.serial,previousStage=this.room?.game?.stage;
    await this.advance(now);
    if(!this.room)return;
    const id=attachment.id;
    if(!id||!this.ctx.getWebSockets(id).includes(socket)||socket.readyState!==1)return;
    try{
      if(typeof message!=='string'||message.length>4096)throw Error('Invalid message.');
      command(this.room,id,JSON.parse(message),now,countries);
      await this.persist();this.broadcast();
    }catch(e){
      if(previousPhase!==this.room.phase||previousIndex!==this.room.game?.index||previousDeadline!==this.room.game?.deadline||previousSerial!==this.room.game?.serial||previousStage!==this.room.game?.stage){await this.persist();this.broadcast();}
      try{socket.send(JSON.stringify({type:'error',message:e.message}));}catch{}
    }
  });}
  async webSocketClose(socket){return this.run(async()=>{
    if(!this.room)return;
    const id=socket.deserializeAttachment()?.id;
    if(id&& !this.ctx.getWebSockets(id).some(other=>other!==socket&&other.readyState===1))disconnect(this.room,id,this.now());
    await this.persist();this.broadcast();
  });}
  async webSocketError(socket){return this.webSocketClose(socket);}
  async alarm(){return this.run(async()=>{
    await this.advance(this.now());
    if(this.room){await this.persist();this.broadcast();}
  });}
}
