// Cooperative and competitive territory games share the room transport,
// but not the quiz's synchronised-round/scoring rules.
import {eligible,flexibleMatch,regions} from '../learning.js';
export const worldLifetime=7*24*60*60*1000, revealMs=3000;
export const worldColours=['#e45756','#438bea','#36a36c','#a66cda','#e79b3d','#20b4bb','#e76aa3','#a8b947','#7656c1','#c37545','#59b6ec','#d4c35c','#ae456d','#207e83','#e48b78','#8495df','#69a84e','#b24b39','#d28cc9','#5584a1','#d6ab78','#53783c','#9d7587','#8d683d','#6acbc1','#c6a4ef','#e5b34f','#5471bd','#a1cf91','#bd5b91','#7d9da8','#df7851'];
export const aroundFriendsTitle=region=>!region||region==='World'?'Around the World with Friends':'Around '+region+' with Friends';
export const defaultWorldSettings={play:'coop',region:'World',mode:'choice',highlight:true,seconds:20};
const online=r=>r.players.filter(p=>p.connected&&!p.left);
const active=r=>r.phase==='world';
const shuffled=(items,random)=>{const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export function validateWorldSettings(s){
 if(!s||!['coop','competitive'].includes(s.play)||!['World',...Object.keys(regions)].includes(s.region)||!['choice','type'].includes(s.mode)||typeof s.highlight!=='boolean'||![0,5,10,15,20,30,60].includes(s.seconds))throw Error('Invalid world game settings.');
 return Object.fromEntries(Object.keys(defaultWorldSettings).map(k=>[k,s[k]]));
}
export function worldColour(room,player){
 if(!worldColours.includes(player.colour))player.colour=worldColours.find(c=>!room.players.some(p=>p!==player&&!p.left&&p.colour===c));
}
function finish(r,now){
 r.phase='results';const g=r.game;g.endedAt=now;g.deadline=null;g.pausedAt=null;g.assignments={};g.reveals={};for(const p of r.players)p.returned=p.left;
}
function makeQuestion(g,target,random){
 const distractors=shuffled(g.pool.filter(id=>id!==target),random).slice(0,3);
 return {target,choices:shuffled([target,...distractors],random),serial:++g.serial};
}
function assign(r,p,random){
 const g=r.game;if(g.assignments[p.id]||g.reveals[p.id])return;
 const available=g.queue.filter(id=>!g.claims[id]);if(!available.length)return;
 const used=new Set(Object.values(g.assignments).map(q=>q.target));
 const target=available.find(id=>!used.has(id))??available[0];
 g.assignments[p.id]=makeQuestion(g,target,random);
}
function fill(r,random){for(const p of online(r))assign(r,p,random);}
function question(r,now,random){
 const g=r.game;
 if(g.index>=g.pool.length){finish(r,now);return;}
 g.stage='question';g.current=makeQuestion(g,g.pool[g.index],random);g.answers={};g.reveal=null;g.deadline=r.settings.seconds?now+r.settings.seconds*1000:null;
}
function reveal(r,now,winner){
 const g=r.game,t=g.current.target;
 g.attempted.push(t);
 if(winner)g.claims[t]=winner;
 g.stage='reveal';g.reveal={target:t,winner};g.deadline=now+revealMs;
}
function allAnswered(r,now){
 if(active(r)&&r.settings.play==='competitive'&&r.game.stage==='question'&&online(r).length&&online(r).every(p=>Object.hasOwn(r.game.answers,p.id)))reveal(r,now,null);
}
export function worldPresence(r,now,random=Math.random){
 if(!active(r))return;
 const g=r.game,players=online(r);
 if(!players.length){
  if(g.pausedAt===null){g.pausedAt=now;g.remaining=g.deadline===null?null:Math.max(0,g.deadline-now);g.deadline=null;}
  return;
 }
 if(g.pausedAt!==null){g.pausedTotal+=now-g.pausedAt;g.pausedAt=null;if(g.remaining!==null)g.deadline=now+g.remaining;g.remaining=null;}
 if(r.settings.play==='coop'){
  const connected=new Set(players.map(p=>p.id));
  for(const id of Object.keys(g.assignments))if(!connected.has(id))delete g.assignments[id];
  for(const id of Object.keys(g.reveals))if(!connected.has(id))delete g.reveals[id];
  if(Object.keys(g.claims).length===g.pool.length&&!Object.keys(g.reveals).length){finish(r,now);return;}
  fill(r,random);
 }else allAnswered(r,now);
}
export function worldTick(r,now,random=Math.random){
 if(!active(r)||r.game.pausedAt!==null)return;
 const g=r.game;
 if(r.settings.play==='coop'){
  for(const [id,v] of Object.entries(g.reveals))if(now>=v.until)delete g.reveals[id];
  if(Object.keys(g.claims).length===g.pool.length&&!Object.keys(g.reveals).length){finish(r,now);return;}
  fill(r,random);
 }else if(g.deadline!==null&&now>=g.deadline){
  if(g.stage==='question')reveal(r,now,null);
  else {g.index++;question(r,now,random);}
 }
}
export function worldDeadline(r){
 const expiry=r.emptySince===null?null:r.emptySince+worldLifetime;
 const g=r.game,values=[expiry];
 if(active(r)&&g.pausedAt===null){values.push(g.deadline,...Object.values(g.reveals).map(v=>v.until));}
 const deadlines=values.filter(v=>v!=null);return deadlines.length?Math.min(...deadlines):null;
}
export function worldCommand(r,p,m,now,countries,random,newId){
 const host=()=>{if(r.host!==p.id)throw Error('Only the host can do that.');};
 const g=r.game;
 switch(m.type){
 case 'settings':
  host();if(r.phase!=='lobby'&&!(r.phase==='results'&&p.returned))throw Error('Game already started.');
  r.settings=validateWorldSettings(m.key===undefined?m.settings:{...r.settings,[m.key]:m.value});return true;
 case 'colour':
  if(r.phase!=='lobby'||!worldColours.includes(m.colour)||r.players.some(other=>other!==p&&!other.left&&other.colour===m.colour))throw Error('That colour is unavailable.');
  p.colour=m.colour;return true;
 case 'start':{
  host();if(r.phase!=='lobby')throw Error('Wait for players to return to the lobby.');
  const players=online(r);if(players.length<2)throw Error('At least two players are required.');
  const pool=shuffled(eligible(countries,r.settings).map(c=>c.id),random);if(!pool.length)throw Error('No countries available.');
  r.players=players;for(const player of players){player.returned=false;worldColour(r,player);}
  r.game={id:newId(),pool,queue:[...pool],claims:{},attempted:[],misses:{},assignments:{},reveals:{},serial:0,index:0,answers:{},current:null,stage:'question',deadline:null,reveal:null,startedAt:now,endedAt:null,pausedAt:null,pausedTotal:0,remaining:null};
  r.phase='world';if(r.settings.play==='coop')fill(r,random);else question(r,now,random);return true;
 }
 case 'answer':{
  if(!active(r)||m.game!==g.id||g.pausedAt!==null)throw Error('That question has ended.');
  const coop=r.settings.play==='coop',q=coop?g.assignments[p.id]:g.current;
  if(!q||m.index!==q.serial||(!coop&&(g.stage!=='question'||Object.hasOwn(g.answers,p.id)||(g.deadline!==null&&now>=g.deadline))))throw Error('That question has ended.');
  if(m.answer!==null&&(typeof m.answer!=='string'||!m.answer.trim()||m.answer.length>128))throw Error('Invalid answer.');
  if(r.settings.mode==='choice'&&m.answer!==null&&!q.choices.includes(m.answer))throw Error('Invalid choice.');
  const correct=m.answer!==null&&(r.settings.mode==='choice'?m.answer===q.target:flexibleMatch(m.answer,countries.find(c=>c.id===q.target).name));
  if(!correct){const misses=g.misses[p.id]??(g.misses[p.id]={});misses[q.target]=(misses[q.target]??0)+1;}
  if(coop){
   delete g.assignments[p.id];
   g.queue=g.queue.filter(id=>id!==q.target);
   if(correct){
    g.claims[q.target]=p.id;
    for(const [id,other] of Object.entries(g.assignments))if(other.target===q.target)delete g.assignments[id];
   }else g.queue.push(q.target);
   g.reveals[p.id]={target:q.target,correct,until:now+revealMs};
   fill(r,random);
  }else{
   g.answers[p.id]=m.answer;
   if(correct)reveal(r,now,p.id);else allAnswered(r,now);
  }
  return true;
 }
 case 'abort':
  host();if(!active(r))throw Error('No active game.');finish(r,now);return true;
 case 'leave':
  if(r.phase==='lobby'||r.phase==='results')return false; // normal lobby removal / results return
  // Leaving is a resumable disconnect, not deletion of the player's claims.
  p.connected=false;r.emptySince=online(r).length?null:r.emptySince??now;
  if(!online(r).some(v=>v.id===r.host)&&online(r).length)r.host=online(r)[0].id;
  worldPresence(r,now,random);return true;
 default:return false;
 }
}
export function worldView(r,p,view,now){
 const g=r.game;
 view.kind='world';
 view.players=r.players.filter(v=>!v.left).map(v=>({id:v.id,name:v.name,avatar:v.avatar,connected:v.connected,returned:v.returned,colour:v.colour,correct:g?Object.values(g.claims).filter(id=>id===v.id).length:0}));
 if(!g||view.phase==='lobby')return view;
 const coop=r.settings.play==='coop';
 Object.assign(view,{game:g.id,total:g.pool.length,claims:g.claims,attempted:coop?Object.keys(g.claims).length:g.attempted.length,elapsed:Math.max(0,(g.endedAt??g.pausedAt??now)-g.startedAt-g.pausedTotal)});
 if(view.phase==='results'){
  view.review=Object.entries(g.misses[p.id]??{}).map(([target,count])=>({target,count}));
  view.unclaimed=g.pool.filter(id=>!g.claims[id]);return view;
 }
 const q=coop?g.assignments[p.id]:g.current;
 const rev=coop?g.reveals[p.id]:g.reveal;
 if(rev)view.reveal=rev;
 if(q){view.index=q.serial;view.question={target:q.target,choices:q.choices,mode:r.settings.mode};}
 if(!coop){view.submitted=Object.hasOwn(g.answers,p.id);view.deadline=g.deadline;view.stage=g.stage;view.players.forEach(v=>{v.answered=Object.hasOwn(g.answers,v.id);});}
 return view;
}
