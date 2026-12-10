import React,{useEffect,useMemo,useState} from 'react';
import countries from '../countries.json';
import {regions} from '../learning';
import {aroundFriendsTitle,worldColours} from '../engine/world-friends';
import {timeLimits} from '../engine/multiplayer';
import {Flag} from './Clues';
import {PlayerAvatar} from './PlayerAvatar';
import {SettingField} from './SettingField';
import {useGameKeys} from '../hooks/useGameKeys';
import {Icon} from '../Icons';

const byId=new Map(countries.map(c=>[c.id,c]));
const fields=[
 ['play','Game type',[['coop','Cooperative'],['competitive','Competitive']]],
 ['region','Region',['World',...Object.keys(regions)].map(r=>[r,aroundFriendsTitle(r),r==='World'?countries.length:regions[r].split(' ').length])],
 ['mode','Answer method',[['type','Spelling'],['choice','Multiple choice']]],
 ['highlight','Target highlight',[[true,'Show target'],[false,'Hide target']]],
 ['seconds','Time per question',[[0,'No time limit'],...timeLimits.map(s=>[s,s+' seconds'])]]
];
const icons={play:{coop:'friends',competitive:'target'},mode:{type:'keyboard',choice:'grid'},highlight:{true:'map',false:'flag'}};
export function WorldLobby({view,room,RoomCode,Players}){
 const host=view.self===view.host,connected=room.status==='connected',settings=view.settings;
 const [tab,setTab]=useState('play');
 const visible=fields.filter(([key])=>key!=='seconds'||settings.play==='competitive');
 const current=visible.find(([key])=>key===tab)??visible[0];
 const self=view.players.find(p=>p.id===view.self);
 const used=new Set(view.players.filter(p=>p.id!==view.self).map(p=>p.colour));
 return <div className="friends-layout friends-lobby-layout world-friends-lobby">
  <RoomCode code={view.code} kind="world"/>
  <Players view={view} send={room.send} canKick={host&&view.canKick&&connected}/>
  <section className="game-panel friends-lobby">
   <div className="friends-section-heading"><h2>Game settings</h2></div>
   {host?<div className="friends-settings-editor quiz-configuration">
    <nav className="settings-nav" role="tablist" aria-label="World game settings" style={{'--tab-count':visible.length}}>{visible.map(([key,label])=><button type="button" key={key} role="tab" aria-selected={current[0]===key} tabIndex={current[0]===key?0:-1} onKeyDown={e=>{const i=visible.findIndex(([id])=>id===key),next=e.key==='Home'?0:e.key==='End'?visible.length-1:e.key==='ArrowLeft'?(i+visible.length-1)%visible.length:e.key==='ArrowRight'?(i+1)%visible.length:null;if(next!==null){e.preventDefault();setTab(visible[next][0]);e.currentTarget.parentElement.children[next].focus();}}} onClick={()=>setTab(key)}><span>{label}</span></button>)}</nav>
    <SettingField key={current[0]} prefix="world" fieldKey={current[0]==='seconds'?'world-time':current[0]} label={current[1]} options={current[2]} value={settings[current[0]]} onChange={(_,value)=>room.send({type:'settings',key:current[0],value})} disabled={!connected} iconFor={v=>icons[current[0]]?.[v]??'clock'} numberFor={v=>current[0]==='seconds'&&v>0?v:undefined}/>
   </div>:<dl className="friends-settings-summary">{visible.map(([key,label,options])=><div key={key}><dt>{label}</dt><dd>{options.find(([value])=>value===settings[key])?.[1]}</dd></div>)}</dl>}
   {settings.play==='competitive'&&<div className="world-colour-picker"><h3>Map colour</h3><div role="group" aria-label="Choose your map colour">{worldColours.map((colour,i)=><button key={colour} type="button" title={'Map colour '+(i+1)} aria-label={'Map colour '+(i+1)} aria-pressed={self?.colour===colour} disabled={!connected||used.has(colour)||!view.canKick} style={{'--player-colour':colour}} onClick={()=>room.send({type:'colour',colour})}>{self?.colour===colour?'✓':''}</button>)}</div></div>}
   <div className="friends-lobby-footer">{host?<button className="submit" disabled={!view.canStart||!connected} onClick={()=>room.send({type:'start'})}>Start game <Icon name="next" size={19}/></button>:<p className="friends-wait">Waiting for host…</p>}</div>
  </section>
 </div>;
}
function Contributions({players,competitive,results,self}){
 const ordered=results&&competitive?[...players].sort((a,b)=>b.correct-a.correct):players;
 return <div className="world-contributions" aria-label="Player contributions">{ordered.map(p=><div key={p.id} className="world-contribution" data-connected={p.connected}>
  {competitive&&<i style={{background:p.colour}}/>}<PlayerAvatar avatar={p.avatar}/><span>{results&&competitive?1+ordered.findIndex(v=>v.correct===p.correct)+'. ':''}{p.name}{p.id===self?' (you)':''}</span><strong>{p.correct}</strong>
 </div>)}</div>;
}
export function WorldPlay({view,room,WorldMap}){
 const [mapStyle,setMapStyle]=useState('nasa'),[guess,setGuess]=useState(''),[selected,setSelected]=useState(null),[sent,setSent]=useState(false),[now,setNow]=useState(()=>Date.now()+room.offset.current);
 const q=view.question,rev=view.reveal,competitive=view.settings.play==='competitive',results=view.phase==='results';
 const country=byId.get(rev?.target??q?.target),claimed=useMemo(()=>Object.keys(view.claims??{}),[view.claims]),players=view.players;
 const owner=id=>players.find(p=>p.id===view.claims?.[id]);
 const colours=useMemo(()=>competitive?Object.fromEntries(claimed.map(id=>[id,players.find(p=>p.id===view.claims?.[id])?.colour])):null,[competitive,claimed,players,view.claims]);
 const connected=room.status==='connected',locked=!connected||!q||!!rev||view.submitted||sent||results;
 useEffect(()=>{setGuess('');setSent(false);},[view.game,view.index]);
 useEffect(()=>{if(room.error)setSent(false);},[room.error]);
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()+room.offset.current),250);return()=>clearInterval(id);},[room.offset]);
 function answer(value){if(locked||(value!==null&&!String(value).trim()))return;if(room.send({type:'answer',game:view.game,index:view.index,answer:value}))setSent(true);}
 useGameKeys(key=>{if(locked||view.settings.mode!=='choice')return false;const i='abcd'.indexOf(key);if(i<0||!q.choices[i])return false;answer(q.choices[i]);return true;});
 const remaining=view.deadline==null?null:Math.max(0,Math.ceil((view.deadline-now)/1000));
 const chosen=byId.get(selected),winner=players.find(p=>p.id===rev?.winner);
 const elapsed=Math.floor(((view.elapsed??0)+(results||!connected?0:Math.max(0,now-view.now)))/1000);
 return <div className="game-content around-the-world-content world-friends-content">
  <div className="game-header"><div className="game-metrics"><span className="around-the-world-count"><strong>{claimed.length}<small> / {view.total}</small></strong><span>{competitive?'Countries claimed':'Countries identified'}</span></span><span className="around-the-world-metric"><strong>{view.total-view.attempted}</strong><span>Remaining</span></span><span className="around-the-world-metric"><strong>{competitive&&!results&&!rev&&remaining!==null?remaining+'s':Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')}</strong><span>{competitive&&!results&&!rev&&remaining!==null?'Time left':'Elapsed'}</span></span></div>
  <div className="mode-switch map-style-switch" role="group" aria-label="Map style">{['nasa','flat'].map(style=><button type="button" key={style} aria-pressed={mapStyle===style} onClick={()=>setMapStyle(style)}>{style==='nasa'?'NASA':'Flat'}</button>)}</div></div>
  <div className="around-the-world-layout" data-region={view.settings.region}>
  {results?<section className="game-panel game-complete around-the-world-question"><Icon name="globe" size={36}/><h2>{competitive?'Game complete':claimed.length===view.total?'Map complete!':'Game ended'}</h2><p>{competitive?view.unclaimed.length+' unclaimed countries':claimed.length+' countries identified together'}</p>{competitive&&<p>{players.filter(p=>p.correct===Math.max(...players.map(v=>v.correct))).map(p=>p.name).join(', ')} {players.filter(p=>p.correct===Math.max(...players.map(v=>v.correct))).length===1?'wins':'share first place'}</p>}<button className="submit" disabled={!connected} onClick={()=>room.send({type:'return'})}>Return to lobby</button><details><summary>Review missed countries</summary><ul className="world-review">{view.review.map(v=><li key={v.target}><img src={'/flags/'+v.target+'.svg'} alt=""/>{byId.get(v.target)?.name}<small>{v.count}</small></li>)}</ul></details></section>:<section className="game-panel around-the-world-question" data-mode={view.settings.mode}>
  {country?<div className="around-the-world-flag-panel"><div className="game-flag"><Flag country={country} alt={rev?'Flag of '+country.name:'National flag to identify'}/></div></div>:<div className="around-the-world-flag-panel"><p role="status">Waiting for the remaining countries…</p></div>}
  <div className="around-the-world-controls" data-mode={view.settings.mode}>
   {rev?<div className="game-feedback" role="status"><strong>{country?.name}</strong><p>{competitive?winner?winner.name+' claimed this country':'No one claimed this country':rev.correct?'Correct!':'Returned to the pool'}</p></div>:q&&<div className="around-the-world-answer" data-mode={view.settings.mode}>
    {view.settings.mode==='choice'?<div className="around-the-world-choices" role="group" aria-label="Country choices">{q.choices.map((id,i)=><button type="button" key={id} data-choice={id} disabled={locked} onClick={()=>answer(id)}><span className="around-the-world-letter">{'ABCD'[i]}</span><span>{byId.get(id)?.name}</span></button>)}</div>:<form className="game-entry" onSubmit={e=>{e.preventDefault();if(!e.nativeEvent.isComposing)answer(guess);}}><input aria-label="Country name" placeholder="Enter country name…" autoComplete="off" autoCorrect="off" spellCheck={false} value={guess} maxLength={120} disabled={locked} onChange={e=>setGuess(e.target.value)}/><button className="submit" disabled={locked||!guess.trim()}>Check</button></form>}
   </div>}
   {!rev&&q&&<div className="around-the-world-actions"><button className="hint-button around-the-world-skip" disabled={locked} onClick={()=>answer(null)}>Skip country</button>{locked&&connected&&<span role="status">Waiting for next question…</span>}</div>}
  </div></section>}
  <WorldMap region={view.settings.region} claimed={claimed} owners={colours} target={!results&&(rev?.target??(view.settings.highlight?q?.target:null))} mapStyle={mapStyle} onCountry={setSelected}/>
  </div>
  {chosen&&claimed.includes(selected)&&<div className="world-country-detail" role="status"><img src={'/flags/'+selected+'.svg'} alt=""/><strong>{chosen.name}</strong><span>{competitive?'Claimed':'Identified'} by {owner(selected)?.name}</span><button className="hint-button" onClick={()=>setSelected(null)} aria-label="Close country details"><Icon name="close" size={18}/></button></div>}
  <Contributions players={players} competitive={competitive} results={results} self={view.self}/>
 </div>;
}
