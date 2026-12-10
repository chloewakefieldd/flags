// Local browser-QA entry point ONLY. The production Wrangler config points
// to multiplayer/worker.js, which does not import this module or expose
// any clock controls. Keep the real Durable Object, storage and WebSockets.
import worker,{QuizRoom as ProductionRoom} from '../../multiplayer/worker.js';
import {intermission} from '../../src/engine/multiplayer.js';

const control=/^\/__qa\/countdown\/([A-HJ-NP-Z2-9]{6})\/(\d+)$/;
export default {
  async fetch(request,env){
    const match=new URL(request.url).pathname.match(control);
    if(!match)return worker.fetch(request,env);
    if(request.method!=='POST')return new Response(null,{status:405});
    // Separate test entry point, bound to loopback with --local in CI.
    const room=env.ROOMS.get(env.ROOMS.idFromName(match[1]));
    return room.fetch('https://room/__qa/countdown/'+match[2],{method:'POST'});
  }
};
export class QuizRoom extends ProductionRoom {
  now(){
    const room=this.room;
    // Freeze only intermissions. Questions and answer times still run on
    // a real elapsed clock, shifted by the previous controlled advancement.
    if(room?.phase==='countdown')return room.game.deadline-intermission;
    return Date.now()+(room?.qaClockOffset??0);
  }
  alarmDeadline(){
    if(this.room?.phase==='countdown')return null;
    const deadline=super.alarmDeadline();
    return deadline===null?null:deadline-(this.room?.qaClockOffset??0);
  }
  async fetch(request){
    const match=new URL(request.url).pathname.match(/^\/__qa\/countdown\/(\d+)$/);
    if(!match||request.method!=='POST')return super.fetch(request);
    return this.run(async()=>{
      // Fail loudly if a test tries to skip the wrong round or a question.
      // Both clients must observe the countdown before calling this route.
      if(this.room?.phase!=='countdown'||this.room.game.index!==Number(match[1]))
        return Response.json({error:'Expected countdown',phase:this.room?.phase,index:this.room?.game?.index},{status:409});
      const deadline=this.room.game.deadline;
      // Offset lives in the persisted test room, so rehydration/reconnects
      // don't lose its clock. The real engine decides the next phase.
      this.room.qaClockOffset=deadline-Date.now();
      await super.advance(deadline);
      await this.persist();
      this.broadcast();
      return Response.json({phase:this.room.phase,index:this.room.game.index,startedAt:this.room.game.startedAt,deadline});
    });
  }
}
