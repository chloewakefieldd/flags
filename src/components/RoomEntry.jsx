import React,{useEffect,useRef,useState} from 'react';
import {Icon} from '../Icons';
import {AvatarEditor,PlayerAvatar} from './PlayerAvatar';
import {worldRegions} from '../engine/games';
import {aroundFriendsTitle} from '../engine/world-friends';
import {normaliseAvatar} from '../engine/avatar.js';
import './Multiplayer.css';

const endpoint=(import.meta.env.VITE_MULTIPLAYER_URL??'').replace(/\/$/,'');
const nameKey='flags-multiplayer-name',sessionKey='flags-multiplayer-session',avatarKey='flags-multiplayer-avatar';
const stored=(storage,key,fallback)=>{try{return storage.getItem(key)??fallback;}catch{return fallback;}};
const remember=(storage,key,value)=>{try{value===null?storage.removeItem(key):storage.setItem(key,value);}catch{}};
const worldSessionKey=code=>'flags-world-room-'+code;
function restoreWorld(code,name){try{const value=JSON.parse(stored(localStorage,worldSessionKey(code),'null'));return value?.name===name&&value?.token?value:null;}catch{return null;}}
function restore(){
  try{const value=JSON.parse(stored(sessionStorage,sessionKey,'null'));return value?.code&&value?.token?value:null;}catch{return null;}
}
export function useRoom(active){
  const [session,setSession]=useState(restore),[view,setView]=useState(null),[status,setStatus]=useState('idle'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const socket=useRef(null),offset=useRef(0),generation=useRef(0);
  const [attempt,setAttempt]=useState(null);
  const sessionRef=useRef(session),pendingRegion=useRef(null);
  function clearError(){setError('');}
  function changeSession(next){sessionRef.current=next;setSession(next);remember(sessionStorage,sessionKey,next?JSON.stringify(next):null);}
  function forget(message=''){
    if(message&&sessionRef.current){
      const {name,code,avatar}=sessionRef.current;
      setAttempt({name,code,avatar,mode:'join'});
    }
    else if(!message)setAttempt(null);
    pendingRegion.current=null;generation.current++;changeSession(null);setView(null);setStatus('idle');setError(message);socket.current?.close();}
  useEffect(()=>{
    if(!active||!session||!endpoint){setView(null);setStatus('idle');return;}
    let stopped=false,retry=0,timer,ws;
    const myGeneration=++generation.current;
    function connect(){
      if(stopped||myGeneration!==generation.current)return;
      setStatus(retry?'reconnecting':'connecting');
      const url=new URL(endpoint+'/rooms/'+session.code);
      url.protocol=url.protocol==='https:'?'wss:':'ws:';
      url.searchParams.set('token',session.token);url.searchParams.set('name',session.name);url.searchParams.set('avatar',normaliseAvatar(session.avatar));
      ws=new WebSocket(url);socket.current=ws;
      let regionSent=false;
      ws.onmessage=event=>{
        if(stopped||myGeneration!==generation.current)return;
        let message;try{message=JSON.parse(event.data);}catch{return;}
        if(message.type==='state'){
          retry=0;offset.current=message.view.now-Date.now();
          const incoming=message.view,received=performance.now();
          const pending=pendingRegion.current;
          if(pending&&pending.token===session.token){
            if(incoming.kind==='world'&&incoming.phase==='lobby'&&incoming.host===incoming.self&&incoming.settings.region!==pending.region){
              if(!regionSent){regionSent=true;ws.send(JSON.stringify({type:'settings',key:'region',value:pending.region}));}
              return;
            }
            pendingRegion.current=null;
          }
          if(incoming.kind==='world')remember(localStorage,worldSessionKey(session.code),JSON.stringify({...session,kind:'world'}));
          setView(old=>({...incoming,receivedAt:incoming.phase==='question'&&old?.phase==='question'&&old.game===incoming.game&&old.index===incoming.index?old.receivedAt:received}));
          setStatus('connected');
        }else if(message.type==='error'){
          if(message.fatal)forget(message.message);else {if(pendingRegion.current){pendingRegion.current=null;ws.close();}setError(message.message);}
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
  },[session,active]);
  function send(message){
    if(socket.current?.readyState!==WebSocket.OPEN||status!=='connected')return false;
    setError('');socket.current.send(JSON.stringify(message));return true;
  }
  async function enter(name,code,avatar,kind='quiz',region='World'){
    name=name.trim();if(!name||busy)return;
    setError('');setBusy(true);
    avatar=normaliseAvatar(avatar);
    setAttempt({name,code,avatar,mode:code?'join':'create'});
    try{
      let next=(code&&restoreWorld(code,name))||{name,code,avatar,kind,token:crypto.randomUUID()};
      if(!code){
        const response=await fetch(endpoint+'/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,avatar,kind})});
        const data=await response.json();
        if(!response.ok)throw Error(data.error||'Could not create room.');
        next={name,avatar,kind,...data};
        if(kind==='world'&&region!=='World'&&worldRegions.includes(region))pendingRegion.current={token:next.token,region};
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
    if(status==='connected'&&(view?.kind!=='world'||view.phase==='lobby')){send({type:'leave'});}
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
export function useRoomEntry(room,inviteCode){
  const initial=()=>({
    name:room?.attempt?.name??stored(sessionStorage,nameKey,stored(localStorage,nameKey,'')),
    code:room?.attempt?.code??inviteCode??'',
    avatar:normaliseAvatar(room?.attempt?.avatar??stored(sessionStorage,avatarKey,stored(localStorage,avatarKey,''))),
    mode:room?.attempt?.mode??(inviteCode?'join':'create')
  });
  const [profile,setProfile]=useState(initial),[editing,setEditing]=useState(false);
  const {name,code,avatar,mode}=profile;
  const change=(key,value)=>setProfile(old=>({...old,[key]:value}));
  const reset=()=>{setProfile(initial());setEditing(false);};
  useEffect(reset,[room?.attempt,inviteCode]);
  const joining=mode==='join',disabled=!name.trim()||room?.busy||(joining&&code.length!==6);
  const switchMode=next=>{if(next!==mode){change('mode',next);room?.clearError();}};
  const updateCode=next=>{change('code',next);room?.clearError();};
  return {name,code,avatar,mode,editing,setEditing,joining,disabled,switchMode,updateCode,reset,
    setName:next=>change('name',next),setAvatar:next=>change('avatar',next)};
}
export function RoomEntryFields({room,entry,region,onRegionChange}){
  const {name,code,avatar,mode,editing,setEditing,joining,switchMode,updateCode,setName,setAvatar}=entry;
  const customiseButton=useRef(null),editorTitle=useRef(null),wasEditing=useRef(false);
  useEffect(()=>{
    if(editing)editorTitle.current?.focus({preventScroll:true});
    else if(wasEditing.current)customiseButton.current?.focus({preventScroll:true});
    wasEditing.current=editing;
  },[editing]);
  if(editing)return <section className="friends-avatar-customise" aria-labelledby="friends-avatar-title">
    <div className="friends-avatar-customise-preview">
      <h3 ref={editorTitle} id="friends-avatar-title" tabIndex={-1}>Customise avatar</h3>
      <PlayerAvatar avatar={avatar}/>
    </div>
    <AvatarEditor value={avatar} onChange={setAvatar}/>
  </section>;
  function navigate(event,index){
    if(room.busy)return;
    const next=event.key==='Home'?0:event.key==='End'?entryTabs.length-1:['ArrowLeft','ArrowRight'].includes(event.key)?1-index:null;
    if(next===null)return;
    event.preventDefault();switchMode(entryTabs[next][0]);event.currentTarget.parentElement.children[next].focus();
  }
  return <section className="friends-entry friends-entry-embedded">
    <nav className="settings-nav friends-entry-tabs" role="tablist" aria-label="Room action" style={{'--tab-count':2}}>
      {entryTabs.map(([id,label,icon],i)=><button type="button" key={id} id={'friends-entry-tab-'+id} role="tab" aria-selected={mode===id} aria-controls={'friends-entry-panel-'+id} tabIndex={mode===id?0:-1} disabled={room.busy} onClick={()=>switchMode(id)} onKeyDown={e=>navigate(e,i)}><Icon name={icon} size={20}/><span>{label}</span></button>)}
    </nav>
    <section className="friends-entry-panel" role="tabpanel" id={'friends-entry-panel-'+mode} aria-labelledby={'friends-entry-tab-'+mode}>
      <div className="friends-entry-fields">
        <div className="friends-profile">
          <div className="friends-profile-avatar"><PlayerAvatar avatar={avatar}/><button ref={customiseButton} type="button" className="hint-button friends-avatar-toggle" aria-label="Customise avatar" disabled={room.busy} onClick={()=>setEditing(true)}>Customise</button></div>
          <div className="friends-profile-inputs">
            <label className="friends-name-label"><input aria-label="Display name" placeholder="Display name" value={name} onChange={e=>{setName(e.target.value);room.clearError();}} maxLength={32} autoComplete="nickname" required disabled={room.busy}/></label>
            {/* Reserve the same space in both modes without rendering a hidden input. */}
            <div className="friends-code-row">{joining?<RoomCodeInput value={code} onChange={updateCode} disabled={room.busy}/>:region!==undefined?<label className="setting-field"><span className="sr-only">Region</span><select aria-label="Region" value={region} disabled={room.busy} onChange={e=>onRegionChange(e.target.value)}>{worldRegions.map(value=><option key={value} value={value}>{aroundFriendsTitle(value)}</option>)}</select></label>:null}</div>
          </div>
        </div>
        {room.error&&<p className="friends-entry-error" role="alert">{room.error==='This game has already started.'?'This room is not accepting players yet. Try again when everyone returns to the lobby.':room.error}</p>}
      </div>
    </section>
  </section>;
}
