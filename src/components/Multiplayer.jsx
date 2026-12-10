import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {regions} from '../learning';
import {Flag} from './Clues';
import {SatelliteMap} from '../SatelliteMap';
import {RegionalMap} from './RegionalMap';
import {intermission,timeLimits} from '../engine/multiplayer';
import {Icon} from '../Icons';
import {SettingField,SettingTile} from './SettingField';
import {useGameKeys} from '../hooks/useGameKeys';
import {AvatarEditor,PlayerAvatar} from './PlayerAvatar';
import {normaliseAvatar} from '../engine/avatar.js';
import {roomURL} from '../engine/routes.js';
import {warmQuizAssets,questionAssetsReady} from './multiplayerAssets';
import './Multiplayer.css';

const endpoint=(import.meta.env.VITE_MULTIPLAYER_URL??'').replace(/\/$/,'');
const nameKey='flags-multiplayer-name',sessionKey='flags-multiplayer-session',avatarKey='flags-multiplayer-avatar';
const countryById=new Map(countries.map(c=>[c.id,c]));
const stored=(storage,key,fallback)=>{try{return storage.getItem(key)??fallback;}catch{return fallback;}};
const remember=(storage,key,value)=>{try{value===null?storage.removeItem(key):storage.setItem(key,value);}catch{}};
function restore(){
  try{const value=JSON.parse(stored(sessionStorage,sessionKey,'null'));return value?.code&&value?.token?value:null;}catch{return null;}
}
function useRoom(){
  const [session,setSession]=useState(restore),[view,setView]=useState(null),[status,setStatus]=useState('idle'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const socket=useRef(null),offset=useRef(0),generation=useRef(0);
  const [attempt,setAttempt]=useState(null);
  const sessionRef=useRef(session);
  function clearError(){setError('');}
  function changeSession(next){sessionRef.current=next;setSession(next);remember(sessionStorage,sessionKey,next?JSON.stringify(next):null);}
  function forget(message=''){
    if(message&&sessionRef.current){
      const {name,code,avatar}=sessionRef.current;
      setAttempt({name,code,avatar,mode:'join'});
    }
    else if(!message)setAttempt(null);
    generation.current++;changeSession(null);setView(null);setStatus('idle');setError(message);socket.current?.close();}
  useEffect(()=>{
    if(!session||!endpoint)return;
    let stopped=false,retry=0,timer,ws;
    const myGeneration=++generation.current;
    function connect(){
      if(stopped||myGeneration!==generation.current)return;
      setStatus(retry?'reconnecting':'connecting');
      const url=new URL(endpoint+'/rooms/'+session.code);
      url.protocol=url.protocol==='https:'?'wss:':'ws:';
      url.searchParams.set('token',session.token);url.searchParams.set('name',session.name);url.searchParams.set('avatar',normaliseAvatar(session.avatar));
      ws=new WebSocket(url);socket.current=ws;
      ws.onmessage=event=>{
        if(stopped||myGeneration!==generation.current)return;
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(message.type==='state'){
          retry=0;offset.current=message.view.now-Date.now();
          const incoming=message.view,received=performance.now();
          setView(old=>({...incoming,receivedAt:incoming.phase==='question'&&old?.phase==='question'&&old.game===incoming.game&&old.index===incoming.index?old.receivedAt:received}));
          setStatus('connected');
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
  async function enter(name,code,avatar){
    name=name.trim();if(!name||busy)return;
    setError('');setBusy(true);
    avatar=normaliseAvatar(avatar);
    setAttempt({name,code,avatar,mode:code?'join':'create'});
    try{
      let next={name,code,avatar,token:crypto.randomUUID()};
      if(!code){
        const response=await fetch(endpoint+'/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,avatar})});
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Could not create room.');
        next={name,avatar,...data};
      }
      remember(localStorage,nameKey,name);remember(localStorage,avatarKey,avatar);
      remember(sessionStorage,nameKey,name);remember(sessionStorage,avatarKey,avatar);changeSession(next);
    }catch(e){setError(e.message||'Could not connect.');}finally{setBusy(false);}
  }
  function leave(){
    if(sessionRef.current){
      remember(sessionStorage,nameKey,sessionRef.current.name);
      remember(sessionStorage,avatarKey,normaliseAvatar(sessionRef.current.avatar));
    }
    if(status==='connected'){send({type:'leave'});}
    forget();
  }
  return {session,view,status,error,busy,attempt,clearError,enter,leave,send,offset};
}
// One native input retains normal keyboard, paste and accessibility behaviour.
function RoomCodeInput({value,onChange,disabled}){
  const [selection,setSelection]=useState([value.length,value.length]);
  function readSelection(event){const input=event.currentTarget;setSelection([input.selectionStart??value.length,input.selectionEnd??value.length]);}
  function placeCaret(event){
    const input=event.currentTarget;
    if(event.detail!==1||input.selectionStart!==input.selectionEnd)return;
    const slots=[...input.parentElement.querySelectorAll('.friends-code-slot')];
    const index=slots.findIndex(slot=>{const r=slot.getBoundingClientRect();return event.clientX<r.left+r.width/2;});
    const position=Math.min(value.length,index<0?6:index);
    input.setSelectionRange(position,position);setSelection([position,position]);
  }
  function change(event){
    const input=event.currentTarget,clean=text=>text.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g,'').slice(0,6);
    const next=clean(input.value),position=clean(input.value.slice(0,input.selectionStart??input.value.length)).length;
    onChange(next);
    input.value=next;input.setSelectionRange(position,position);
    setSelection([position,position]);
  }
  return <label className="friends-code-label">
    <span className="friends-code-field" data-complete={value.length===6}>
      {!value&&<span className="friends-code-guide" aria-hidden="true">Room code</span>}
      <span className="friends-code-slots" aria-hidden="true">{Array.from({length:6},(_,index)=><span key={index} className="friends-code-slot" data-filled={Boolean(value[index])} data-active={selection[0]===selection[1]&&index===Math.min(selection[0],5)} data-selected={index>=selection[0]&&index<selection[1]}>{value[index]??''}</span>)}</span>
      <input className="friends-code-input" aria-label="Room code" value={value} onChange={change} onSelect={readSelection} onFocus={readSelection} onClick={placeCaret} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" required disabled={disabled}/>
    </span>
  </label>;
}
const entryTabs=[['create','Create room','plus'],['join','Join room','enter']];
function Entry({room,inviteCode}){
  const [name,setName]=useState(()=>room.attempt?.name??stored(sessionStorage,nameKey,stored(localStorage,nameKey,''))),[code,setCode]=useState(room.attempt?.code??inviteCode??''),[avatar,setAvatar]=useState(()=>normaliseAvatar(room.attempt?.avatar??stored(sessionStorage,avatarKey,stored(localStorage,avatarKey,''))));
  const [mode,setMode]=useState(()=>room.attempt?.mode??(inviteCode?'join':'create')),[editing,setEditing]=useState(false);
  const switchMode=next=>{if(next!==mode){setMode(next);room.clearError();}};
  const updateCode=next=>{setCode(next);room.clearError();};
  const joining=mode==='join',disabled=!name.trim()||room.busy||(joining&&code.length!==6);
  function navigate(event,index){
    if(room.busy)return;
    const next=event.key==='Home'?0:event.key==='End'?entryTabs.length-1:['ArrowLeft','ArrowRight'].includes(event.key)?1-index:null;
    if(next===null)return;
    event.preventDefault();switchMode(entryTabs[next][0]);event.currentTarget.parentElement.children[next].focus();
  }
  return <section className="game-panel friends-entry">
    <nav className="settings-nav friends-entry-tabs" role="tablist" aria-label="Room action" style={{'--tab-count':2}}>
      {entryTabs.map(([id,label,icon],i)=><button type="button" key={id} id={'friends-entry-tab-'+id} role="tab" aria-selected={mode===id} aria-controls={'friends-entry-panel-'+id} tabIndex={mode===id?0:-1} disabled={room.busy} onClick={()=>switchMode(id)} onKeyDown={e=>navigate(e,i)}><Icon name={icon} size={20}/><span>{label}</span></button>)}
    </nav>
    <section className="friends-entry-panel" role="tabpanel" id={'friends-entry-panel-'+mode} aria-labelledby={'friends-entry-tab-'+mode}>
      <form onSubmit={e=>{e.preventDefault();if(!disabled)room.enter(name,joining?code:'',avatar);}}>
        <div className="friends-profile"><div className="friends-profile-avatar"><PlayerAvatar avatar={avatar}/><button type="button" className="hint-button friends-avatar-toggle" aria-label={editing?'Close avatar editor':'Customise avatar'} aria-expanded={editing} aria-controls={editing?'friends-avatar-options':undefined} disabled={room.busy} onClick={()=>setEditing(v=>!v)}>{editing?'Close':'Customise'}</button></div><label className="friends-name-label"><input aria-label="Display name" placeholder="Display name" value={name} onChange={e=>{setName(e.target.value);room.clearError();}} maxLength={32} autoComplete="nickname" required disabled={room.busy}/></label></div>
        {editing&&<div id="friends-avatar-options"><AvatarEditor value={avatar} onChange={setAvatar} onDone={()=>setEditing(false)}/></div>}
        {joining&&<RoomCodeInput value={code} onChange={updateCode} disabled={room.busy}/>}
        {room.error&&<p className="friends-entry-error" role="alert">{room.error==='This game has already started.'?'This room is not accepting players yet. Try again when everyone returns to the lobby.':room.error}</p>}
        <div className="friends-actions"><button type="submit" className="submit" disabled={disabled}>{joining?'Join room':'Create room'}<Icon name="next" size={18}/></button></div>
      </form>
    </section>
  </section>;
}

const questionLabels={both:'Flag and map',flag:'Flag only',map:'Map only',reverse:'Choose flag',locate:'Find on map',mixed:'Mixed'};
const fields=[
  ['clue','Question style',Object.entries(questionLabels)],
  ['region','Region',['World',...Object.keys(regions)].map(v=>[v,v,v==='World'?countries.length:regions[v].split(' ').length])],
  ['mode','Answer method',[['choice','Multiple choice'],['type','Type answer']]],
  ['difficulty','Difficulty',[['random','Random'],['similar','Challenging']]],
  ['spelling','Spelling',[['exact','Exact'],['flexible','Flexible']]],
  ['length','Questions',[['10','10 countries'],['20','20 countries'],['50','50 countries'],['all','All countries']]],
  ['seconds','Time per question',timeLimits.map(v=>[v,v+' seconds'])]
];
const categories=[
  ['question','Question style','flag',['clue']],
  ['region','Region','globe',['region']],
  ['game','Game length','game',['length','seconds']],
  ['answers','Answers','target',['mode','difficulty','spelling']]
];
const fieldIcons={clue:{both:'flagMap',flag:'flag',map:'map',reverse:'grid',locate:'locate',mixed:'shuffle'},mode:{choice:'grid',type:'keyboard'},difficulty:{random:'shuffle',similar:'target'},spelling:{exact:'letters',flexible:'keyboard'}};
function fieldValue(settings,key){
  return key==='mode'&&['reverse','locate'].includes(settings.clue)?'choice':settings[key];
}
function applicable(settings,key){
  const forced=['reverse','locate'].includes(settings.clue);
  if(key==='mode')return !forced;
  if(key==='difficulty')return settings.clue!=='locate'&&(forced||settings.mode==='choice'||settings.clue==='mixed');
  if(key==='spelling')return !forced&&settings.mode==='type';
  return true;
}
function fieldNumber(key,value){
  return key==='length'?(value==='all'?'∞':value):key==='seconds'?value:undefined;
}
function LobbySettings({settings,host,connected,send}){
  const [category,setCategory]=useState('question');
  if(!host)return <dl className="friends-settings-summary">{fields.filter(([key])=>key==='mode'||applicable(settings,key)).map(([key,label,options])=>{
    const value=fieldValue(settings,key);
    const [,text,count]=options.find(([option])=>option===value);
    return <div key={key} className={'setting-'+key} data-setting={key} data-value={value}>
      <dt>{key==='difficulty'?'Difficulty':key==='length'?'Game length':key==='seconds'?'Time limit':label}</dt>
      <dd className="friends-selected-tile"><span className="sr-only">{text}</span><span aria-hidden="true" className="setting-static-selected"><SettingTile fieldKey={key} option={value} text={text} count={count} number={fieldNumber(key,value)} icon={fieldIcons[key]?.[value]}/></span></dd>
    </div>;
  })}</dl>;
  const current=categories.find(([id])=>id===category);
  function navigate(event,index){
    const next=event.key==='Home'?0:event.key==='End'?categories.length-1:event.key==='ArrowLeft'?(index+categories.length-1)%categories.length:event.key==='ArrowRight'?(index+1)%categories.length:null;
    if(next===null)return;
    event.preventDefault();setCategory(categories[next][0]);event.currentTarget.parentElement.children[next].focus();
  }
  return <div className="friends-settings-editor quiz-configuration">
    <nav className="settings-nav" style={{'--tab-count':categories.length}} role="tablist" aria-label="Quiz settings categories">
      {categories.map(([id,label,icon],i)=><button key={id} type="button" role="tab" id={'friends-tab-'+id} aria-selected={category===id} aria-controls={'friends-panel-'+id} tabIndex={category===id?0:-1} onClick={()=>setCategory(id)} onKeyDown={e=>navigate(e,i)}><Icon name={icon} size={21}/><span>{label}</span></button>)}
    </nav>
    <section key={category} role="tabpanel" id={'friends-panel-'+category} aria-labelledby={'friends-tab-'+category} className="settings-panel">
      {!current[3].some(key=>applicable(settings,key))&&<p className="friends-note">This question style does not need additional answer settings.</p>}
      {current[3].filter(key=>applicable(settings,key)).map(key=>{
        const [,label,options]=fields.find(([id])=>id===key);
        return <SettingField key={key} prefix="friends" fieldKey={key} label={key==='clue'?'Question type':label} options={options} value={fieldValue(settings,key)} disabled={!connected||!applicable(settings,key)} hideLabel={['clue','region'].includes(key)} onChange={(key,value)=>send({type:'settings',key,value})} iconFor={value=>fieldIcons[key]?.[value]} numberFor={v=>fieldNumber(key,v)}/>;
      })}
    </section>
  </div>;
}
function PlayerName({player,view,playing}){
  const answered=view.phase==='question'&&player.answered;
  const status=!player.connected?'Disconnected':answered?'Answered':view.phase==='question'?'Thinking':'Ready';
  return <div className="friends-identity"><span className="friends-avatar-wrap"><PlayerAvatar avatar={player.avatar}/>{playing&&<span className="friends-avatar-status" data-status={!player.connected?'offline':answered?'answered':'waiting'} title={status} aria-hidden="true">{!player.connected?<Icon name="minusCircle" size={10}/>:answered?<Icon name="check" size={10}/>:null}</span>}</span><div className="friends-name"><strong title={player.name}>{player.name}{!playing&&player.id===view.self?' (you)':''}{playing&&player.id===view.self&&<span className="sr-only"> (you)</span>}</strong>{!playing&&player.id===view.host&&<small>Host</small>}</div></div>;
}
function Players({view,send,canKick=false,playing=false}){
  const players=[...view.players].sort((a,b)=>Number(b.id===view.host)-Number(a.id===view.host));
  const answered=players.filter(p=>p.answered).length;
  const active=view.phase==='question';
  return <aside className={'game-panel friends-players'+(playing?' friends-players-playing':'')} aria-label="Players">
    <div className="friends-row friends-players-heading"><h2>Players</h2>{!playing&&<span>{players.length} / 32</span>}</div>
    {playing&&<div className="friends-player-progress">{active?answered+' of '+players.length+' answered':'Next round'}</div>}
    <ul>{players.map(p=>{
      const status=!p.connected?'Disconnected':playing?(active?(p.answered?'Answered':'Thinking…'):'Ready'):view.phase==='lobby'&&!p.returned?'Reviewing results':'';
      return <li key={p.id} aria-label={p.name+(p.id===view.self?' (you)':'')} data-self={p.id===view.self} data-answered={active&&p.answered} data-connected={p.connected}>
        <PlayerName player={p} view={view} playing={playing}/>
        {status&&<span className="friends-player-status" title={status}>{active&&p.answered&&p.connected?<Icon name="check" size={16}/>:!p.connected?<Icon name="minusCircle" size={16}/>:<span aria-hidden="true" className="friends-status-dot"/>}<span className="friends-player-status-text">{status}</span></span>}
        {canKick&&p.id!==view.self&&<button type="button" className="friends-remove" onClick={()=>send({type:'kick',id:p.id})} title={'Remove '+p.name} aria-label={'Remove '+p.name}><Icon name="close" size={18}/></button>}
      </li>;
    })}</ul>
  </aside>;
}
function RoomCode({code}){
  const [copyStatus,setCopyStatus]=useState('');
  const reset=useRef(null);
  useEffect(()=>()=>clearTimeout(reset.current),[]);
  async function copy(link=false){
    clearTimeout(reset.current);
    try{
      if(link&&typeof navigator.share==='function'){
        try{await navigator.share({title:'Quiz with Friends',text:'Join my flags quiz',url:roomURL(code)});setCopyStatus('Shared');reset.current=setTimeout(()=>setCopyStatus(''),2200);return;}catch(e){if(e.name==='AbortError')return;}
      }
      await navigator.clipboard.writeText(link?roomURL(code):code);setCopyStatus(link?'Link copied':'Copied');
    }catch{setCopyStatus('Unable to copy. Room code: '+code);}
    reset.current=setTimeout(()=>setCopyStatus(''),2200);
  }
  return <section className="game-panel friends-room-code"><div><span className="friends-eyebrow">Room code</span><strong>{code}</strong></div><button type="button" className="hint-button friends-copy" onClick={()=>copy()}><Icon name={copyStatus==='Copied'?'check':'copy'} size={17}/>{copyStatus==='Copied'?'Copied':'Copy code'}</button><button type="button" className="hint-button friends-copy" onClick={()=>copy(true)}><Icon name={copyStatus==='Link copied'||copyStatus==='Shared'?'check':'share'} size={17}/>{copyStatus==='Link copied'?'Link copied':copyStatus==='Shared'?'Shared':'Share invite'}</button><span role="status" className="sr-only">{copyStatus}</span></section>;
}
function Lobby({view,send,connected}){
  const host=view.self===view.host;
  const reviewing=view.players.filter(p=>p.connected&&!p.returned),online=view.players.filter(p=>p.connected).length;
  const blocked=!connected?'Reconnecting to the room…':reviewing.length?'Waiting for '+(reviewing.length===1?reviewing[0].name+' to finish reviewing.':reviewing.length+' players to finish reviewing.'):view.players.length<2?'Waiting for another player to join.':online<2?'Waiting for at least two players to connect.':'Waiting for the room to be ready.';
  const selected=key=>fields.find(([id])=>id===key)[2].find(([value])=>value===fieldValue(view.settings,key))?.[1];
  const poolCount=view.settings.region==='World'?countries.length:regions[view.settings.region]?.split(' ').length??countries.length;
  const questionCount=view.settings.length==='all'?poolCount:Math.min(Number(view.settings.length),poolCount);
  return <div className="friends-layout friends-lobby-layout">
    <RoomCode code={view.code}/>
    <Players view={view} send={send} canKick={host&&view.canKick&&connected}/>
    <section className="game-panel friends-lobby">
      <div className="friends-section-heading"><h2>Quiz settings</h2></div>
      <LobbySettings settings={view.settings} host={host} connected={connected} send={send}/>
      <div className="friends-lobby-footer">
        {host&&<div className="friends-settings-recap" aria-label="Selected quiz settings"><span className="friends-recap-primary">{view.settings.region} · {questionCount} {questionCount===1?'question':'questions'} · {view.settings.seconds}s per question</span><span className="friends-recap-secondary">{['clue','mode','difficulty','spelling'].filter(key=>key==='mode'||applicable(view.settings,key)).map(selected).filter(Boolean).join(' · ')}</span></div>}
        {host?<><button className="submit" disabled={!view.canStart||!connected} onClick={()=>send({type:'start'})}>Start game <Icon name="next" size={19}/></button>{(!view.canStart||!connected)&&<p className="friends-note" role="status">{blocked}</p>}</>:<p className="friends-wait" role="status"><span aria-hidden="true" className="friends-status-dot"/>Waiting for host…</p>}
      </div>
    </section>
  </div>;
}
function useRemaining(deadline,offset){
  const [now,setNow]=useState(()=>Date.now()+offset.current);
  useEffect(()=>{const update=()=>setNow(Date.now()+offset.current);update();const timer=setInterval(update,80);return ()=>clearInterval(timer);},[deadline,offset]);
  return Math.max(0,deadline-now);
}
function RoundHeader({view,offset,countdown=false}){
  const left=useRemaining(view.deadline,offset),whole=Math.ceil(left/1000);
  const fraction=Math.min(1,left/(view.settings.seconds*1000));
  return <div className="friends-round-header" data-countdown={countdown} data-urgent={!countdown&&left<=Math.min(5000,view.settings.seconds*250)}>
    <strong className="friends-round-number">Question {view.index+1} / {view.total}</strong>
    <span className="friends-clock" aria-label={countdown?undefined:'Time remaining'}>{!countdown&&whole+'s'}</span>
    <span className="friends-timer-track" aria-hidden="true"><span style={{width:countdown?'0%':fraction*100+'%'}}/></span>
  </div>;
}
function Countdown({view,offset}){
  const left=useRemaining(view.deadline,offset),whole=Math.ceil(left/1000),fraction=Math.min(1,left/intermission);
  return <section className="game-panel friends-round friends-countdown">
    <RoundHeader view={view} offset={offset} countdown/>
    <div className="friends-countdown-body"><h2>{view.index===0?'Get ready':'Next question'}</h2><div className="friends-countdown-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="friends-ring-track" cx="60" cy="60" r="54"/><circle className="friends-ring-progress" cx="60" cy="60" r="54" pathLength="100" strokeDasharray="100" strokeDashoffset={100*(1-fraction)} transform="rotate(-90 60 60)"/></svg>
      <span key={whole} className="friends-clock" aria-label="Seconds until next question">{whole}</span>
    </div></div>
  </section>;
}
function LocationClue({country,locked,answer}){
  const slot=useRef(null),[limit,setLimit]=useState(295);
  useLayoutEffect(()=>{
    const node=slot.current;
    const measure=()=>setLimit(Math.max(160,Math.floor(node.clientHeight-(node.querySelector('h2')?.offsetHeight??30)-80)));
    measure();const observer=new ResizeObserver(measure);observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  return <div className="locate-clue" ref={slot}><h2>{country.name}</h2><RegionalMap target={country} locked={locked} onPick={c=>answer(c.id)} maxHeight={limit} compact/></div>;
}
function Question({view,send,connected,offset,error}){
  const q=view.question,country=countryById.get(q.target),panel=useRef(null);
  const [guess,setGuess]=useState(''),[pending,setPending]=useState(false),[picked,setPicked]=useState(null);
  useEffect(()=>{if(!connected||error)setPending(false);},[connected,error]);
  // Local diagnostic: message reception to decoded clue assets plus a
  // rendering opportunity. This is not a network or exact paint measurement
  // and must never alter the authoritative timer or answer scoring.
  useEffect(()=>{
    let active=true,frame=0;
    const node=panel.current;
    if(q.clue==='locate')return;
    questionAssetsReady(q).then(async ready=>{
      if(!active||!ready)return;
      const images=[...node.querySelectorAll('.flag,.choice-flag')];
      try{await Promise.all(images.map(img=>typeof img.decode==='function'?img.decode():Promise.resolve()));}catch{return;}
      if(!active)return;
      frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
        if(!active)return;
        const elapsed=Math.max(0,performance.now()-view.receivedAt);
        node.dataset.clueReady='true';
        node.dataset.clueReadyMs=String(Math.round(elapsed));
        if(Number.isFinite(view.receivedAt))performance.measure('flags:multiplayer:clue-ready',{start:view.receivedAt,end:performance.now()});
      });});
    });
    return ()=>{active=false;cancelAnimationFrame(frame);};
  },[view.game,view.index]);
  const locked=!connected||view.submitted||pending;
  const selected=view.submitted?view.ownAnswer??picked:picked;
  function answer(value){if(!locked&&send({type:'answer',game:view.game,index:view.index,answer:value})){setPicked(value);setPending(true);}}
  useGameKeys(key=>{
    if(locked||q.mode!=='choice'||q.clue==='locate')return false;
    const index=['a','b','c','d'].indexOf(key);
    if(index<0||!q.choices[index])return false;
    answer(q.choices[index]);return true;
  });
  return <section ref={panel} className="game-panel friends-round friends-question" data-clue={q.clue} data-mode={q.mode}>
    <RoundHeader view={view} offset={offset}/>
    <div className={'clues clues-'+q.clue}>
      {['both','flag'].includes(q.clue)&&<figure className="clue flag-clue"><Flag country={country}/></figure>}
      {['both','map'].includes(q.clue)&&<figure className="clue"><SatelliteMap country={country} autoFrame/></figure>}
      {q.clue==='locate'&&<LocationClue country={country} locked={locked} answer={answer}/>}
      {q.clue==='reverse'&&<div className="reverse-prompt">{country.name}</div>}
    </div>
    {q.clue!=='locate'&&(q.mode==='type'?<form className="entry-row" onSubmit={e=>{e.preventDefault();if(guess.trim()&&!e.nativeEvent.isComposing)answer(guess);}}><input aria-label="Country name" value={view.submitted&&typeof view.ownAnswer==='string'?view.ownAnswer:guess} onChange={e=>setGuess(e.target.value)} disabled={locked} placeholder="Enter the country name…" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={128}/><button className="submit" disabled={locked||!guess.trim()}>Submit</button></form>:<div className={'choices'+(q.clue==='reverse'?' flag-choices':'')}>{q.choices.map((id,i)=><button key={id} type="button" disabled={locked} aria-pressed={selected===id} data-picked={selected===id} aria-keyshortcuts={'ABCD'[i]} aria-label={q.clue==='reverse'?'Flag '+'ABCD'[i]:undefined} onClick={()=>answer(id)}><span className="choice-letter">{'ABCD'[i]}</span><span className="choice-name">{q.clue==='reverse'?<img className="choice-flag" src={'/flags/'+id+'.svg'} alt="" draggable={false}/>:countryById.get(id).name}</span><span className="friends-choice-tick" aria-hidden="true">{selected===id&&<Icon name="check" size={18}/>}</span></button>)}</div>)}
    <div className="friends-answer-footer" data-locked={locked}><p role="status">{view.submitted?<><Icon name="check" size={18}/>Waiting for other players…</>:pending?'Submitting…':''}</p><button className="hint-button" disabled={locked} onClick={()=>answer(null)}>Skip question</button></div>
  </section>;
}
function Playing({view,room}){
  const connected=room.status==='connected';
  return <div className="friends-layout friends-playing-layout">
    <Players view={view} playing/>
    {view.phase==='countdown'?<Countdown view={view} offset={room.offset}/>:<Question key={view.game+':'+view.index} view={view} send={room.send} connected={connected} offset={room.offset} error={room.error}/>}
  </div>;
}
function ordinal(rank){
  const suffix=rank%100>=11&&rank%100<=13?'th':({1:'st',2:'nd',3:'rd'}[rank%10]??'th');
  return rank+suffix;
}
function Results({view,room}){
  const top=view.rankings.filter(p=>p.rank<=3),self=view.rankings.find(p=>p.id===view.self);
  const tied=view.rankings.some(p=>p.id!==self?.id&&p.correct===self?.correct);
  const joint=view.rankings.some(p=>p.id!==self?.id&&p.rank===self?.rank);
  const [filter,setFilter]=useState('all'),[expanded,setExpanded]=useState(null);
  const sameScore=view.rankings.filter(p=>p.id!==self?.id&&p.correct===self?.correct);
  const faster=sameScore.some(p=>p.rank<self?.rank),slower=sameScore.some(p=>p.rank>self?.rank);
  const tieNote=joint?'You share this position with another player.':faster&&slower?'Answering speed determined your position among players with the same score.':faster?'You finished behind an equally accurate player on answering speed.':slower?(self?.rank===1?'You won on answering speed.':'You placed ahead of an equally accurate player on answering speed.'):'Players with the same score are ranked by how quickly they answered correctly.';
  const review=view.review.map((q,i)=>({q,i})).filter(({q})=>filter==='all'||(filter==='correct'?q.response?.correct:filter==='incorrect'?q.response?.answer!=null&&!q.response.correct:q.response?.answer==null));
  const correct=view.review.filter(q=>q.response?.correct).length,incorrect=view.review.filter(q=>q.response?.answer!=null&&!q.response.correct).length,unanswered=view.total-correct-incorrect;
  return <section className="friends-results">
    <div className="game-panel friends-result-hero" data-winner={self?.rank===1}><div className="friends-section-heading"><h2>Game complete!</h2><span className="friends-note">{view.rankings.length} players</span></div>
      <div className="friends-personal-result"><div><span className="friends-eyebrow">Your score</span><strong>{self?.correct??0}<small> / {view.total}</small></strong></div><div><span className="friends-eyebrow">Your position</span><strong className="friends-position" data-rank={self?.rank} data-joint={joint}>{joint&&<span className="friends-joint-prefix">Joint </span>}{self?ordinal(self.rank):'–'}<small> place</small></strong></div></div>
      <div className="friends-podium" data-places={new Set(top.map(p=>p.rank)).size}>{(new Set(top.map(p=>p.rank)).size===3?[2,1,3]:[1,2,3]).map(rank=>{const group=top.filter(p=>p.rank===rank);return group.length>0&&<div key={rank} className="friends-podium-place" data-rank={rank}><div className="friends-podium-medal" aria-hidden="true">{rank===1?<Icon name="trophy" size={27}/>:<span/>}</div><div className="friends-podium-names">{group.slice(0,3).map(p=><strong key={p.id}><PlayerAvatar avatar={p.avatar}/>{p.name}</strong>)}{group.length>3&&<small>+{group.length-3} more</small>}</div><span>{group[0].correct} / {view.total}</span><b>{rank}</b></div>;})}</div>
      <div className="friends-table-wrap"><table><thead><tr><th>Rank</th><th>Player</th><th>Correct</th></tr></thead><tbody>{view.rankings.map(p=><tr key={p.id} data-self={p.id===view.self}><td>{p.rank}</td><td><span className="friends-ranking-name"><PlayerAvatar avatar={p.avatar}/><span>{p.name}{p.left?' (left)':''}{p.id===view.self?' (you)':''}</span></span></td><td>{p.correct}/{view.total}</td></tr>)}</tbody></table></div>
      {tied&&<p className="friends-note">{tieNote}</p>}
      <button className="submit" disabled={room.status!=='connected'} onClick={()=>room.send({type:'return'})}>Return to lobby <Icon name="next" size={18}/></button>
    </div>
    <div className="game-panel friends-result-review"><div className="friends-section-heading"><h2>Your answers</h2><span className="friends-note">{view.total} questions</span></div>
      <div className="friends-review-filters" role="group" aria-label="Filter answers">{[['all','All',view.total],['correct','Correct',correct],['incorrect','Incorrect',incorrect],['unanswered','Unanswered',unanswered]].map(([id,label,count])=><button key={id} type="button" aria-label={label} aria-pressed={filter===id} onClick={()=>setFilter(id)} data-filter={id}><strong>{count}</strong><span>{label}</span></button>)}</div>
      <div className="friends-answer-distribution" aria-hidden="true">{[['correct',correct],['incorrect',incorrect],['unanswered',unanswered]].map(([kind,count])=><span key={kind} data-kind={kind} style={{flex:count}}/>)}</div>
      <ol className="friends-review">{review.map(({q,i})=>{
        const a=q.response,name=countryById.get(q.target).name,answer=a?.answer==null?(a?'Skipped':'No answer'):q.mode==='type'?a.answer:countryById.get(a.answer)?.name??a.answer;
        const status=a?.correct?'Correct':a?.answer!=null?'Incorrect':a?'Skipped':'Time expired';
        const comparison=a?.answer!=null&&!a.correct?(q.mode==='type'?countries.find(c=>c.name.toLowerCase()===String(a.answer).trim().toLowerCase()):countryById.get(a.answer)):null;
        const showMap=['map','locate'].includes(q.clue);
        const row=<><span className="friends-review-number">{i+1}</span><span className="friends-review-flag"><img src={'/flags/'+q.target+'.svg'} alt=""/></span><div className="friends-review-answer"><strong>{name}</strong>{!a?.correct&&<p>{a?.answer!=null?'Your answer: '+answer:answer==='Skipped'?'Skipped':'Time expired'}</p>}</div><span className={'friends-review-status '+(a?.correct?'friends-answered':a?.answer!=null?'friends-incorrect':'')} title={status}><Icon name={a?.correct?'checkCircle':a?.answer!=null?'xCircle':'minusCircle'} size={21}/><span className="sr-only">{status}</span></span><span className="friends-review-chevron" aria-hidden="true">{comparison&&<Icon name="chevronDown" size={16}/>}</span></>;
        return <li key={i}>{comparison?<button type="button" className="friends-review-row" aria-label={(expanded===i?'Hide comparison':'Compare answers')+': '+name} aria-expanded={expanded===i} onClick={()=>setExpanded(v=>v===i?null:i)}>{row}</button>:<div className="friends-review-row">{row}</div>}{comparison&&expanded===i&&<div className="friends-review-comparison"><div className="friends-comparison-grid">{[[countryById.get(q.target),'Correct answer'],[comparison,'Your answer']].map(([c,label])=><div key={label}><small>{label}</small><strong>{c.name}</strong>{showMap?<SatelliteMap country={c} autoFrame/>:<img src={'/flags/'+c.id+'.svg'} alt={c.name+' flag'}/>}</div>)}</div></div>}</li>;
      })}</ol>{review.length===0&&<p className="friends-note friends-review-empty" role="status">{filter==='correct'?'No correct answers.':filter==='incorrect'?'No incorrect answers.':filter==='unanswered'?'No unanswered questions.':'No answers to review.'}</p>}
    </div>
  </section>;
}
function RoomConfirmation({request,onClose}){
  const dialog=useRef(null);
  useEffect(()=>{if(request&&!dialog.current.open)dialog.current.showModal();else if(!request&&dialog.current.open)dialog.current.close();},[request]);
  function confirm(){const action=request?.action;dialog.current.close();onClose();action?.();}
  return <dialog ref={dialog} className="friends-confirm-dialog" aria-labelledby="friends-confirm-title" onCancel={onClose}>
    {request&&<><h2 id="friends-confirm-title">{request.title}</h2><p>{request.message}</p><div className="friends-confirm-actions"><button type="button" className="hint-button" autoFocus onClick={()=>{dialog.current.close();onClose();}}>Cancel</button><button type="button" className="settings-confirm-reset" onClick={confirm}>{request.label}</button></div></>}
  </dialog>;
}
export function Multiplayer({inviteCode}){
  const room=useRoom(),view=room.view;
  const previous=useRef(null),[notice,setNotice]=useState(null),[confirmation,setConfirmation]=useState(null);
  const navigationAllowed=useRef(false);
  const live=['question','countdown'].includes(view?.phase);
  useEffect(()=>{
    if(!view){previous.current=null;setNotice(null);return;}
    const old=previous.current;
    previous.current={code:view.code,host:view.host,phase:view.phase};
    if(old?.code!==view.code){setNotice(null);return;}
    if(old.phase!==view.phase)setNotice(null);
    const notify=text=>setNotice({text,code:view.code,phase:view.phase});
    if(old.host!==view.host&&view.host===view.self)notify('You’re now the host.');
    else if(['question','countdown'].includes(old.phase)&&view.phase==='lobby')notify('The game was abandoned. You’re back in the lobby.');
  },[view?.code,view?.host,view?.phase,view?.self]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),4500);return ()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{
    if(!endpoint)return;
    return warmQuizAssets(countries);
  },[]);
  useEffect(()=>{
    if(!['question','countdown'].includes(view?.phase))return;
    function guard(e){
      const button=e.target.closest?.('.main-navigation button');
      if(!button||button.disabled||navigationAllowed.current)return;
      e.preventDefault();e.stopPropagation();
      setConfirmation({title:'Leave the quiz screen?',message:'The game will continue without you.',label:'Leave screen',action:()=>{navigationAllowed.current=true;try{button.click();}finally{navigationAllowed.current=false;}}});
    }
    document.addEventListener('click',guard,true);
    return ()=>document.removeEventListener('click',guard,true);
  },[view?.phase]);
  if(!endpoint)return <section className="game-panel friends-entry"><h2>Multiplayer is not configured</h2><p>The game service needs to be deployed before rooms can be created.</p></section>;
  return <div className="game-content friends-content" data-phase={view?.phase??'entry'}>
    {notice&&notice.code===view?.code&&notice.phase===view?.phase&&<p className={['question','countdown'].includes(view.phase)?'sr-only':'friends-notice'} role="status">{notice.text}</p>}
    {room.session&&room.error&&<p role="alert" className="storage-warning">{room.error}</p>}
    {room.session&&room.status!=='connected'&&<p role="status">{room.status==='reconnecting'?'Connection lost. Reconnecting…':'Connecting to room…'}</p>}
    {!room.session?<Entry key={inviteCode??''} room={room} inviteCode={inviteCode}/>:view?.phase==='lobby'?<Lobby view={view} send={room.send} connected={room.status==='connected'}/>:view?.phase==='results'?<Results view={view} room={room}/>:view?<Playing view={view} room={room}/>:null}
    {room.session&&<div className="friends-room-actions">{view?.host===view?.self&&live&&<button className="hint-button" disabled={room.status!=='connected'} onClick={()=>setConfirmation({title:'Abandon game?',message:'End this game and return everyone to the lobby.',label:'Abandon game',action:()=>room.send({type:'abort'})})}>Abandon game</button>}<button className="hint-button friends-leave" onClick={()=>{if(!live)room.leave();else setConfirmation({title:'Leave room?',message:'The game will continue without you. Your existing answers will be retained.',label:'Leave room',action:room.leave});}}>Leave room</button></div>}
    <RoomConfirmation request={confirmation} onClose={()=>setConfirmation(null)}/>
  </div>;
}
