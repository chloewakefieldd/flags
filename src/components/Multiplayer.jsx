import React,{useEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {clueNames,regions} from '../learning';
import {Flag} from './Clues';
import {SatelliteMap} from '../SatelliteMap';
import {RegionalMap} from './RegionalMap';
import {timeLimits} from '../engine/multiplayer';
import {useGameKeys} from '../hooks/useGameKeys';
import './Multiplayer.css';

const endpoint=(import.meta.env.VITE_MULTIPLAYER_URL??'').replace(/\/$/,'');
const nameKey='flags-multiplayer-name',sessionKey='flags-multiplayer-session';
const countryById=new Map(countries.map(c=>[c.id,c]));
const stored=(storage,key,fallback)=>{try{return storage.getItem(key)??fallback;}catch{return fallback;}};
const remember=(storage,key,value)=>{try{value===null?storage.removeItem(key):storage.setItem(key,value);}catch{}};
function restore(){
  try{const value=JSON.parse(stored(sessionStorage,sessionKey,'null'));return value?.code&&value?.token?value:null;}catch{return null;}
}
function useRoom(){
  const [session,setSession]=useState(restore),[view,setView]=useState(null),[status,setStatus]=useState('idle'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const socket=useRef(null),offset=useRef(0),generation=useRef(0);
  function changeSession(next){setSession(next);remember(sessionStorage,sessionKey,next?JSON.stringify(next):null);}
  function forget(message=''){generation.current++;changeSession(null);setView(null);setStatus('idle');setError(message);socket.current?.close();}
  useEffect(()=>{
    if(!session||!endpoint)return;
    let stopped=false,retry=0,timer,ws;
    const myGeneration=++generation.current;
    function connect(){
      if(stopped||myGeneration!==generation.current)return;
      setStatus(retry?'reconnecting':'connecting');
      const url=new URL(endpoint+'/rooms/'+session.code);
      url.protocol=url.protocol==='https:'?'wss:':'ws:';
      url.searchParams.set('token',session.token);url.searchParams.set('name',session.name);
      ws=new WebSocket(url);socket.current=ws;
      ws.onmessage=event=>{
        if(stopped||myGeneration!==generation.current)return;
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(message.type==='state'){
          retry=0;offset.current=message.view.now-Date.now();setView(message.view);setStatus('connected');
        }else if(message.type==='error'){
          if(message.fatal)forget(message.message);else setError(message.message);
        }
      };
      ws.onclose=event=>{
        if(stopped||myGeneration!==generation.current)return;
        if([4001,4003,4004,4008].includes(event.code)){forget(event.reason||'Room closed.');return;}
        setStatus('reconnecting');
        timer=setTimeout(connect,Math.min(10000,500*2**Math.min(retry++,5)));
      };
    }
    connect();
    return ()=>{stopped=true;clearTimeout(timer);ws?.close();if(socket.current===ws)socket.current=null;};
  },[session]);
  function send(message){
    if(socket.current?.readyState!==WebSocket.OPEN||status!=='connected')return false;
    setError('');socket.current.send(JSON.stringify(message));return true;
  }
  async function enter(name,code){
    name=name.trim();if(!name||busy)return;
    setError('');setBusy(true);
    try{
      let next={name,code,token:crypto.randomUUID()};
      if(!code){
        const response=await fetch(endpoint+'/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Could not create room.');
        next={name,...data};
      }
      remember(localStorage,nameKey,name);changeSession(next);
    }catch(e){setError(e.message||'Could not connect.');}finally{setBusy(false);}
  }
  function leave(){
    if(status==='connected'){send({type:'leave'});}
    forget();
  }
  return {session,view,status,error,busy,enter,leave,send,offset};
}
function Entry({room}){
  const [name,setName]=useState(()=>stored(localStorage,nameKey,'')),[code,setCode]=useState('');
  return <section className="game-panel friends-entry">
    <h2>Play with friends</h2><p>Create a room or enter a friend's six-character code.</p>
    <form onSubmit={e=>{e.preventDefault();if(code.length===6)room.enter(name,code);}}>
      <label>Display name<input value={name} onChange={e=>setName(e.target.value)} maxLength={32} autoComplete="nickname" required/></label>
      <label>Room code<input className="friends-code-input" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g,'').slice(0,6))} placeholder="ABC234" autoCapitalize="characters" autoComplete="off"/></label>
      <div className="friends-actions"><button type="button" className="submit" disabled={!name.trim()||room.busy} onClick={()=>room.enter(name,'')}>Create room</button><button type="submit" className="hint-button" disabled={!name.trim()||code.length!==6||room.busy}>Join room</button></div>
    </form>
  </section>;
}
const fields=[
  ['clue','Question style',[...Object.entries(clueNames).filter(([id])=>id!=='study'),['mixed','Mixed']]],
  ['region','Region',['World',...Object.keys(regions)].map(v=>[v,v])],
  ['mode','Answer method',[['choice','Multiple choice'],['type','Type answer']]],
  ['difficulty','Multiple choice',[['random','Random'],['similar','Challenging']]],
  ['spelling','Spelling',[['exact','Exact'],['flexible','Flexible']]],
  ['length','Questions',[['10','10'],['20','20'],['50','50'],['all','All countries']]],
  ['seconds','Time per question',timeLimits.map(v=>[v,v+' seconds'])]
];
function Players({view,send,canKick=false}){
  return <aside className="game-panel friends-players"><div className="friends-row"><h2>Players</h2><span>{view.players.length} / 32</span></div>
    <ul>{view.players.map(p=><li key={p.id}><span className="friends-player-name">{p.name}{p.id===view.self?' (you)':''}{p.id===view.host?' · Host':''}</span>
      <span className={p.answered?'friends-answered':''}>{!p.connected?'Disconnected':view.phase==='question'?(p.answered?'Answered':'Thinking…'):view.phase==='lobby'&&!p.returned?'Reviewing results':''}</span>
      {canKick&&p.id!==view.self&&<button className="hint-button" onClick={()=>send({type:'kick',id:p.id})} aria-label={'Remove '+p.name}>Remove</button>}</li>)}</ul>
  </aside>;
}
function Lobby({view,send,connected}){
  const host=view.self===view.host;
  return <div className="friends-layout"><section className="game-panel friends-lobby"><div className="friends-room-code"><span>Room code</span><strong>{view.code}</strong><p>Friends enter this code to join.</p></div>
    <h2>Quiz settings</h2><div className="friends-settings">{fields.map(([key,label,options])=><label key={key}>{label}<select aria-label={label} disabled={!host||!connected||(key==='mode'&&['reverse','locate'].includes(view.settings.clue))||(key==='spelling'&&(view.settings.mode==='choice'||['reverse','locate'].includes(view.settings.clue)))} value={key==='mode'&&['reverse','locate'].includes(view.settings.clue)?'choice':view.settings[key]} onChange={e=>send({type:'settings',key,value:key==='seconds'?Number(e.target.value):e.target.value})}>{options.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>)}</div>
    {host?<><button className="submit" disabled={!view.canStart||!connected} onClick={()=>send({type:'start'})}>Start game</button>{!view.canStart&&<p className="friends-note">At least two connected players are required, and players must finish reviewing the previous game.</p>}</>:<p className="friends-note">Waiting for the host to start the game.</p>}
  </section><Players view={view} send={send} canKick={host&&view.canKick&&connected}/></div>;
}
function Clock({deadline,offset,countdown=false}){
  const [now,setNow]=useState(()=>Date.now()+offset.current);
  useEffect(()=>{const update=()=>setNow(Date.now()+offset.current);update();const timer=setInterval(update,100);return ()=>clearInterval(timer);},[deadline,offset]);
  const left=Math.max(0,deadline-now);
  return <span className="friends-clock" aria-label={countdown?'Seconds until next question':'Time remaining'}>{countdown?Math.ceil(left/1000):(left/1000).toFixed(1)+'s'}</span>;
}
function Question({view,send,connected,offset,error}){
  const q=view.question,country=countryById.get(q.target);
  const [guess,setGuess]=useState(''),[pending,setPending]=useState(false),[picked,setPicked]=useState(null);
  useEffect(()=>{if(!connected||error)setPending(false);},[connected,error]);
  const locked=!connected||view.submitted||pending;
  function answer(value){if(!locked&&send({type:'answer',game:view.game,index:view.index,answer:value})){setPicked(value);setPending(true);}}
  useGameKeys(key=>{
    if(locked||q.mode!=='choice'||q.clue==='locate')return false;
    const index=['a','b','c','d'].indexOf(key);
    if(index<0||!q.choices[index])return false;
    answer(q.choices[index]);return true;
  });
  return <section className="game-panel friends-question">
    <div className="friends-row"><strong>Question {view.index+1} / {view.total}</strong><Clock deadline={view.deadline} offset={offset}/></div>
    <div className={'clues clues-'+q.clue}>
      {['both','flag'].includes(q.clue)&&<figure className="clue flag-clue"><Flag country={country}/></figure>}
      {['both','map'].includes(q.clue)&&<figure className="clue"><SatelliteMap country={country}/></figure>}
      {q.clue==='locate'&&<div className="locate-clue"><h2>{country.name}</h2><RegionalMap target={country} locked={locked} onPick={c=>answer(c.id)}/></div>}
      {q.clue==='reverse'&&<div className="reverse-prompt">{country.name}</div>}
    </div>
    {q.clue!=='locate'&&(q.mode==='type'?<form className="entry-row" onSubmit={e=>{e.preventDefault();if(guess.trim()&&!e.nativeEvent.isComposing)answer(guess);}}><input aria-label="Country name" value={guess} onChange={e=>setGuess(e.target.value)} disabled={locked} placeholder="Enter the country name…" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={128}/><button className="submit" disabled={locked||!guess.trim()}>Submit</button></form>:<div className={'choices'+(q.clue==='reverse'?' flag-choices':'')}>{q.choices.map((id,i)=><button key={id} type="button" disabled={locked} aria-pressed={picked===id} data-picked={picked===id} aria-keyshortcuts={'ABCD'[i]} aria-label={q.clue==='reverse'?'Flag '+'ABCD'[i]:undefined} onClick={()=>answer(id)}><span className="choice-letter">{'ABCD'[i]}</span><span className="choice-name">{q.clue==='reverse'?<img className="choice-flag" src={'/flags/'+id+'.svg'} alt="" draggable={false}/>:countryById.get(id).name}</span></button>)}</div>)}
    <div className="friends-actions"><button className="hint-button" disabled={locked} onClick={()=>answer(null)}>Skip</button><p role="status">{view.submitted?'Answer locked. Waiting for other players…':pending?'Submitting…':''}</p></div>
  </section>;
}
function Playing({view,room}){
  const connected=room.status==='connected',host=view.host===view.self;
  return <><div className="friends-layout">
    {view.phase==='countdown'?<section className="game-panel friends-countdown"><h2>{view.index===0?'Get ready':'Next question'}</h2><Clock deadline={view.deadline} offset={room.offset} countdown/><p>Question {view.index+1} / {view.total}</p></section>:<Question key={view.game+':'+view.index} view={view} send={room.send} connected={connected} offset={room.offset} error={room.error}/>}
    <Players view={view}/></div>{host&&<button className="hint-button" disabled={!connected} onClick={()=>{if(window.confirm('End the game and return everyone to the lobby?'))room.send({type:'abort'});}}>Abandon game</button>}</>;
}
function Results({view,room}){
  const top=view.rankings.filter(p=>p.rank<=3);
  return <section className="game-panel friends-results"><h2>Game complete!</h2>
    <div className="friends-podium">{[2,1,3].map(rank=>{const group=top.filter(p=>p.rank===rank);return group.length>0&&<div key={rank} className="friends-podium-place" data-rank={rank}><strong>{group.map(p=>p.name).join(' / ')}</strong><span>{group[0].correct} / {view.total}</span><b>{rank}</b></div>;})}</div>
    <div className="friends-table-wrap"><table><thead><tr><th>Rank</th><th>Player</th><th>Correct</th><th>Correct answer time</th></tr></thead><tbody>{view.rankings.map(p=><tr key={p.id}><td>{p.rank}</td><td>{p.name}{p.left?' (left)':''}{p.id===view.self?' (you)':''}</td><td>{p.correct}/{view.total}</td><td>{(p.time/1000).toFixed(3)}s</td></tr>)}</tbody></table></div>
    <h3>Your answers</h3><ol className="friends-review">{view.review.map((q,i)=>{
      const a=q.response,name=countryById.get(q.target).name,answer=a?.answer==null?(a?'Skipped':'No answer'):q.mode==='type'?a.answer:countryById.get(a.answer)?.name??a.answer;
      return <li key={i}><img src={'/flags/'+q.target+'.svg'} alt=""/><div><strong>{name}</strong><p>Your answer: {answer}</p></div><span className={a?.correct?'friends-answered':''}>{a?.correct?'Correct':a?.answer!=null?'Incorrect':'Unanswered'}</span></li>;
    })}</ol><button className="submit" disabled={room.status!=='connected'} onClick={()=>room.send({type:'return'})}>Return to lobby</button>
  </section>;
}
export function Multiplayer(){
  const room=useRoom(),view=room.view;
  if(!endpoint)return <section className="game-panel friends-entry"><h2>Multiplayer is not configured</h2><p>The game service needs to be deployed before rooms can be created.</p></section>;
  return <div className="game-content friends-content">
    {room.error&&<p role="alert" className="storage-warning">{room.error}</p>}
    {room.session&&room.status!=='connected'&&<p role="status">{room.status==='reconnecting'?'Connection lost. Reconnecting…':'Connecting to room…'}</p>}
    {!room.session?<Entry room={room}/>:view?.phase==='lobby'?<Lobby view={view} send={room.send} connected={room.status==='connected'}/>:view?.phase==='results'?<Results view={view} room={room}/>:view?<Playing view={view} room={room}/>:null}
    {room.session&&<button className="hint-button friends-leave" onClick={()=>{if(!view||view.phase==='lobby'||window.confirm('Leave this game? Your existing results will be retained.'))room.leave();}}>Leave room</button>}
  </div>;
}
