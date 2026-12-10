import {clueNames,defaultSettings,eligible,emptyStats,flexibleMatch,forcedChoice,nextPracticeRound,regionOf,regions,sessionLimit} from '../learning.js';
import {matchesName} from '../game.js';
import {normaliseAvatar} from './avatar.js';
import {defaultWorldSettings,worldLifetime,worldColour,worldPresence,worldTick,worldDeadline,worldCommand,worldView} from './world-friends.js';

export const timeLimits=[5,10,15,20,30,60];
export const styles=[...Object.keys(clueNames).filter(id=>id!=='study'),'mixed'];
export const defaultMultiplayerSettings={clue:'both',region:'World',difficulty:'random',spelling:'exact',length:'20',mode:'choice',seconds:20};
export const maxPlayers=32, intermission=3000, roomLifetime=900000;
export function validateSettings(value){
  if(!value||!styles.includes(value.clue)||!['World',...Object.keys(regions)].includes(value.region)||
    !['random','similar'].includes(value.difficulty)||!['exact','flexible'].includes(value.spelling)||
    !['10','20','50','all'].includes(value.length)||!['type','choice'].includes(value.mode)||!timeLimits.includes(value.seconds))throw Error('Invalid quiz settings.');
  return Object.fromEntries(Object.keys(defaultMultiplayerSettings).map(key=>[key,value[key]]));
}
export function displayName(value){
  if(typeof value!=='string'||!value.trim()||value.trim().length>32||/[\x00-\x1f\x7f]/.test(value))throw Error('Enter a name between 1 and 32 characters.');
  return value.trim();
}
export function shuffle(values,random=Math.random){
  const result=[...values];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
export function makeDeck(countries,settings,random=Math.random){
  const options={...defaultSettings,...validateSettings(settings),practice:'exam'};
  const limit=sessionLimit(options,eligible(countries,options)), deck=[];
  const concrete=styles.filter(clue=>clue!=='mixed');
  for(let i=0;i<limit;i++){
    const clue=options.clue==='mixed'?concrete[Math.floor(random()*concrete.length)]:options.clue;
    const mode=forcedChoice(clue)?'choice':options.mode;
    const round=nextPracticeRound(countries,{...options,clue},emptyStats(),mode,deck.map(q=>q.target),deck.at(-1)?.target,random);
    if(!round)break;
    deck.push({target:round.target.id,choices:round.choices.map(c=>c.id),clue,mode});
  }
  return deck;
}
export function newRoom(code,host,now,kind='quiz'){
  const room={code,kind:kind==='world'?'world':'quiz',host:host.id,players:[{...host,name:displayName(host.name),avatar:normaliseAvatar(host.avatar),connected:false,left:false,returned:true}],settings:{...defaultMultiplayerSettings},phase:'lobby',game:null,blockedTokens:[],emptySince:now};
  if(room.kind==='world'){room.settings={...defaultWorldSettings};worldColour(room,room.players[0]);}return room;
}
export function connect(room,identity,now){
  if((room.blockedTokens??[]).includes(identity.token))throw Error('You were removed from this room.');
  let player=room.players.find(p=>p.token===identity.token&&!p.left);
  if(!player){
    if(room.phase!=='lobby'&&!(room.kind==='world'&&room.phase==='world'&&room.settings.play==='coop'))throw Error('This game has already started.');
    if(room.players.filter(p=>!p.left).length>=maxPlayers)throw Error('This room is full.');
    const name=displayName(identity.name);
    player={id:identity.id,token:identity.token,name,avatar:normaliseAvatar(identity.avatar),connected:false,left:false,returned:true};
    room.players.push(player);
  }
  if(room.kind==='world'){worldColour(room,player);if(room.phase==='world')player.returned=false;}
  player.connected=true;room.emptySince=null;
  // A player who returned before a disconnection can rejoin the lobby.
  if(!room.players.some(p=>p.id===room.host&&p.connected&&!p.left))room.host=player.id;
  if(room.kind==='world')worldPresence(room,now);
  return player.id;
}
export function settlePresence(room,now){
  const connected=room.players.filter(p=>p.connected&&!p.left);
  if(!connected.some(p=>p.id===room.host)&&connected.length)room.host=connected[0].id;
  room.emptySince=connected.length?null:room.emptySince??now;
  if(room.phase==='results'&&connected.length>0&&connected.every(p=>p.returned)){
    room.phase='lobby';room.game=null;
    room.players=room.players.filter(p=>!p.left);
    for(const p of room.players)p.returned=true;
  }
}
export function disconnect(room,id,now,leave=false){
  const player=room.players.find(p=>p.id===id);
  if(!player)return;
  player.connected=false;
  if(leave){player.left=true;player.returned=true;}
  if(room.phase==='lobby'&&leave)room.players=room.players.filter(p=>p.id!==id);
  settlePresence(room,now);
  if(room.kind==='world')worldPresence(room,now);
}
function requireHost(room,id){if(id!==room.host)throw Error('Only the host can do that.');}
function beginCountdown(room,now){room.phase='countdown';room.game.deadline=now+intermission;}
function beginQuestion(room,now){
  room.phase='question';room.game.startedAt=now;room.game.deadline=now+room.settings.seconds*1000;
}
function finishQuestion(room,now){
  if(room.game.index+1===room.game.deck.length){
    room.phase='results';room.game.deadline=null;
    for(const p of room.players)p.returned=p.left;
  }else{room.game.index++;beginCountdown(room,now);}
}
export function tick(room,now){
  if(room.emptySince!==null&&now>=room.emptySince+(room.kind==='world'?worldLifetime:roomLifetime))return false;
  if(room.kind==='world'){worldTick(room,now);return true;}
  if(room.phase==='countdown'&&now>=room.game.deadline)beginQuestion(room,now);
  else if(room.phase==='question'&&now>=room.game.deadline)finishQuestion(room,now);
  return true;
}
export function nextDeadline(room){
  if(room.kind==='world')return worldDeadline(room);
  const values=[room.emptySince===null?null:room.emptySince+roomLifetime,room.game?.deadline].filter(v=>v!=null);
  return values.length?Math.min(...values):null;
}
function maybeAdvance(room,now){
  if(room.phase==='question'&&room.game.participants.every(id=>room.players.find(p=>p.id===id)?.left||room.game.answers[id][room.game.index]))finishQuestion(room,now);
}
export function command(room,id,message,now,countries,random=Math.random,newId=()=>crypto.randomUUID()){
  const player=room.players.find(p=>p.id===id&&p.connected&&!p.left);
  if(!player)throw Error('Your session is no longer active.');
  if(!message||typeof message!=='object')throw Error('Invalid message.');
  if(room.kind==='world'&&worldCommand(room,player,message,now,countries,random,newId))return;
  switch(message.type){
    case 'settings':
      requireHost(room,id);if(room.phase!=='lobby'&&!(room.phase==='results'&&player.returned))throw Error('Game already started.');
      room.settings=validateSettings(message.key===undefined?message.settings:{...room.settings,[message.key]:message.value});break;
    case 'kick':{
      requireHost(room,id);if(room.phase!=='lobby'||message.id===id)throw Error('Cannot remove this player.');
      const removed=room.players.find(p=>p.id===message.id);
      if(!removed)throw Error('Player not found.');
      room.blockedTokens=[...(room.blockedTokens??[]),removed.token].slice(-256);disconnect(room,message.id,now,true);break;
    }
    case 'start':{
      requireHost(room,id);if(room.phase!=='lobby')throw Error('Wait for players to return to the lobby.');
      const players=room.players.filter(p=>p.connected&&!p.left);
      if(players.length<2)throw Error('At least two players are required.');
      const deck=makeDeck(countries,room.settings,random);
      if(!deck.length)throw Error('No questions available.');
      room.players=players;
      for(const p of players)p.returned=false;
      room.game={id:newId(),deck,index:0,participants:players.map(p=>p.id),answers:Object.fromEntries(players.map(p=>[p.id,{}])),orders:Object.fromEntries(players.map(p=>[p.id,deck.map(q=>shuffle(q.choices,random))])),deadline:null,startedAt:null};
      beginCountdown(room,now);break;
    }
    case 'answer':{
      const game=room.game;
      if(room.phase!=='question'||message.game!==game.id||message.index!==game.index||now>=game.deadline)throw Error('That question has ended.');
      if(!game.participants.includes(id)||game.answers[id][game.index])throw Error('Answer already submitted.');
      const q=game.deck[game.index],target=countries.find(c=>c.id===q.target), answer=message.answer;
      let correct=false;
      if(answer!==null){
        if(typeof answer!=='string'||!answer.trim()||answer.length>128)throw Error('Invalid answer.');
        if(q.mode==='type')correct=room.settings.spelling==='flexible'?flexibleMatch(answer,target.name):matchesName(answer,target.name);
        else{
          const valid=q.clue==='locate'?countries.some(c=>c.id===answer&&regionOf(c.id)===regionOf(target.id)):q.choices.includes(answer);
          if(!valid)throw Error('Invalid choice.');
          correct=answer===q.target;
        }
      }
      game.answers[id][game.index]={answer,correct,time:Math.max(0,now-game.startedAt)};
      maybeAdvance(room,now);break;
    }
    case 'return':
      if(room.phase!=='results')throw Error('Results are not available.');
      player.returned=true;settlePresence(room,now);break;
    case 'abort':
      requireHost(room,id);if(!['countdown','question'].includes(room.phase))throw Error('No active game.');
      room.phase='lobby';room.game=null;room.players=room.players.filter(p=>!p.left);
      for(const p of room.players)p.returned=true;
      break;
    case 'leave':
      disconnect(room,id,now,true);maybeAdvance(room,now);break;
    default:throw Error('Unknown message.');
  }
}
export function rankings(room){
  const game=room.game;
  const rows=game.participants.map(id=>{
    const answers=Object.values(game.answers[id]).filter(a=>a.correct);
    const p=room.players.find(p=>p.id===id);
    return {id,name:p.name,avatar:normaliseAvatar(p.avatar),correct:answers.length,time:answers.reduce((sum,a)=>sum+a.time,0),left:p.left};
  }).sort((a,b)=>b.correct-a.correct||a.time-b.time);
  return rows.map((row,i)=>({...row,rank:1+rows.findIndex(other=>other.correct===row.correct&&other.time===row.time)}));
}
// Each player receives only their own choices, current clue and answer status.
// No future deck, tokens, scores or correctness leave the server mid-game.
export function viewFor(room,id,now){
  const player=room.players.find(p=>p.id===id),game=room.game;
  if(!player||player.left)return null;
  const phase=room.phase==='results'&&player.returned?'lobby':room.phase;
  const view={code:room.code,self:id,host:room.host,phase,settings:room.settings,now,
    players:room.players.filter(p=>!p.left).map(p=>({id:p.id,name:p.name,avatar:normaliseAvatar(p.avatar),connected:p.connected,returned:p.returned,answered:room.phase==='question'&&!!game.answers[p.id]?.[game.index]})),
    canKick:room.phase==='lobby',canStart:room.phase==='lobby'&&room.players.filter(p=>p.connected&&!p.left).length>=2};
  if(room.kind==='world')return worldView(room,player,view,now);
  if(phase==='countdown'||phase==='question'){
    Object.assign(view,{game:game.id,index:game.index,total:game.deck.length,deadline:game.deadline});
    if(phase==='question'){
      const q=game.deck[game.index];
      view.question={clue:q.clue,mode:q.mode,target:q.target,choices:game.orders[id][game.index]};
      view.submitted=!!game.answers[id][game.index];
      if(view.submitted)view.ownAnswer=game.answers[id][game.index].answer;
    }
  }
  if(phase==='results'){
    view.total=game.deck.length;view.rankings=rankings(room);
    view.review=game.deck.map((q,i)=>({clue:q.clue,mode:q.mode,target:q.target,response:game.answers[id][i]??null}));
  }
  return view;
}
