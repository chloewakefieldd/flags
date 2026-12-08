import React,{useEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {Screen} from './Screen';
import {preloadCountryOutline} from '../SatelliteMap';
import {flexibleMatch,regionOf} from '../learning';
import {readLedger} from '../storage/ledger';
import {GAME_KEYS,newSpot,spotRound,spotScore,spotAnswer,spotNext,pairNote,newConquest,conquestAnswer,conquestNext,readGame,writeGame} from '../engine/games';

const byId=new Map(countries.map(c=>[c.id,c]));
const make={spot:()=>newSpot(countries),conquer:()=>newConquest(countries)};
function useGame(kind,epoch){
 const [state,setState]=useState(()=>readGame(kind,epoch,countries)??make[kind]());
 const current=useRef(state),failed=useRef(false);
 const [warning,setWarning]=useState(false);
 const publish=next=>{current.current=next;setState(next);};
 function save(next){
  const active=readLedger();
  if(active&&active.epoch!==epoch)return;
  const ok=writeGame(kind,epoch,next);failed.current=!ok;setWarning(!ok);
 }
 useEffect(()=>{
  const existing=readGame(kind,epoch,countries);
  if(existing)publish(existing);else save(current.current);
  const sync=e=>{
   if(e.key!==GAME_KEYS[kind])return;
   const latest=readGame(kind,epoch,countries);
   if(latest&&!failed.current)publish(latest);
  };
  window.addEventListener('storage',sync);
  return ()=>window.removeEventListener('storage',sync);
 },[kind,epoch]);
 function update(change){
  const active=readLedger();
  if(active&&active.epoch!==epoch)return;
  const previous=(!failed.current&&readGame(kind,epoch,countries))||current.current;
  const next=change(previous);publish(next);
  if(next!==previous)save(next);
 }
 return [state,update,warning];
}
function GameWarning({warning}){return warning?<p role="alert" className="storage-warning">Game progress could not be saved on this device.</p>:null;}
function GameHeader({children,onRestart,finished=false}){
 return <div className="game-header"><div className="game-metrics">{children}</div><button className="hint-button" onClick={()=>{if(finished||window.confirm('Start a new game? Your current game will be replaced.'))onRestart();}}><Icon name="repeat" size={18}/>New game</button></div>;
}
function GameFlag({id,alt=''}){return <div className="game-flag"><img src={'/flags/'+id+'.svg'} alt={alt} draggable="false"/></div>;}
function Spot({epoch}){
 const [state,update,warning]=useGame('spot',epoch);
 const round=spotRound(state),review=state.review,picked=review?state.answers.at(-1):null,correct=picked===round?.target;
 return <div className="game-content">
  <GameHeader onRestart={()=>update(()=>make.spot())} finished={!round}><span><strong>{spotScore(state)}</strong> correct</span><span>Round <strong>{Math.min(state.answers.length+(review?0:1),state.deck.length)}/{state.deck.length}</strong></span></GameHeader>
  <GameWarning warning={warning}/>
  {!round?<section className="game-panel game-complete" aria-live="polite"><Icon name="check" size={32}/><h2>Comparison complete!</h2><p>You identified {spotScore(state)} of {state.deck.length} flags correctly.</p><button className="submit" onClick={()=>update(()=>make.spot())}>Play again <Icon name="next" size={18}/></button></section>:<>
   <section className="game-panel">
    <h2 className="game-question">Which is the flag of {byId.get(round.target).name}?</h2>
    <div className="game-pair" role="group" aria-label="Choose the correct flag">
     {round.choices.map((id,i)=><button key={id} className={'game-option'+(review?(id===round.target?' game-correct':id===picked?' game-incorrect':''):'')} disabled={review} aria-label={review?byId.get(id).name+(id===round.target?', correct answer':id===picked?', your answer':''):'Flag '+(i?'B':'A')} onClick={()=>update(s=>spotAnswer(s,state.answers.length,id))}>
      <GameFlag id={id}/><span>{review?byId.get(id).name:'Flag '+(i?'B':'A')}{review&&(id===round.target||id===picked)&&<Icon name={id===round.target?'check':'close'} size={18}/>}</span>
     </button>)}
    </div>
    {review&&<div className="game-feedback" role="status"><strong className={correct?'game-positive':'game-negative'}>{correct?'Correct!':'Not quite.'}</strong><p>{pairNote(round.choices)}</p></div>}
    {review&&<button className="submit" onClick={()=>update(spotNext)}>{state.answers.length===state.deck.length?'See results':'Next pair'} <Icon name="next" size={18}/></button>}
   </section>
   <p className="game-caption">Ten pairs of similar flags. Pick the correct design and learn how to tell them apart.</p>
  </>}
 </div>;
}
const regions=[...new Set(countries.map(c=>regionOf(c.id)))];
function ConquestMap({claimed}){
 const [paths,setPaths]=useState({});
 useEffect(()=>{
  let active=true;
  (async()=>{for(let i=0;i<countries.length&&active;i+=12){
   const batch=await Promise.all(countries.slice(i,i+12).map(async c=>[c.id,await preloadCountryOutline(c.id)]));
   if(active)setPaths(old=>({...old,...Object.fromEntries(batch)}));
  }})();
  return ()=>{active=false;};
 },[]);
 const won=new Set(claimed);
 return <section className="game-panel conquest-map">
  <svg viewBox="0 0 360 180" role="img" aria-label={claimed.length+' of '+countries.length+' countries conquered on the world map'}>
   <rect width="360" height="180" fill="var(--raised)"/>
   {countries.map(c=><g key={c.id} data-country={c.id} data-claimed={won.has(c.id)} fill={won.has(c.id)?'#438b60':'#8b9095'} stroke="var(--surface)" strokeWidth=".22" fillRule="evenodd">
    <title>{c.name}: {won.has(c.id)?'Conquered':'Remaining'}</title>
    {paths[c.id]&&[-360,0,360].map(x=><path key={x} d={paths[c.id]} transform={'translate('+x+' 0)'}/>)}
    {(!paths[c.id]||c.area<65000)&&<circle cx={c.point[0]} cy={c.point[1]} r={won.has(c.id)?1.55:1.05}/>}
   </g>)}
  </svg>
  <div className="game-legend"><span><i style={{background:'#438b60'}}/>Conquered</span><span><i style={{background:'#8b9095'}}/>Remaining</span></div>
  <div className="game-regions">{regions.map(region=>{
   const pool=countries.filter(c=>regionOf(c.id)===region),count=pool.filter(c=>won.has(c.id)).length;
   return <div key={region}><span>{region}</span><progress aria-label={region+' conquered'} value={count} max={pool.length}/><strong>{count}/{pool.length}</strong></div>;
  })}</div>
 </section>;
}
function Conquer({epoch}){
 const [state,update,warning]=useGame('conquer',epoch);
 const [guess,setGuess]=useState('');
 const id=state.result?.id??state.queue[0],country=byId.get(id),finished=!state.queue.length&&!state.result;
 useEffect(()=>setGuess(''),[id,state.result]);
 function answer(skip=false){
  if(!country||state.result||(!skip&&!guess.trim()))return;
  update(s=>conquestAnswer(s,id,!skip&&flexibleMatch(guess,country.name)));
 }
 return <div className="game-content">
  <GameHeader onRestart={()=>{setGuess('');update(()=>make.conquer());}} finished={finished}><span><strong>{state.claimed.length}/{countries.length}</strong> conquered</span><span><strong>{state.misses}</strong> mistakes</span></GameHeader>
  <GameWarning warning={warning}/>
  <progress className="conquest-progress" aria-label="World conquered" value={state.claimed.length} max={countries.length}/>
  {finished?<section className="game-panel game-complete" role="status"><Icon name="globe" size={36}/><h2>World conquered!</h2><p>All {countries.length} countries with {state.misses} mistakes.</p><button className="submit" onClick={()=>update(()=>make.conquer())}>Play again</button></section>:country&&<section className="game-panel conquest-question">
   <h2 className="game-question">Name the country</h2>
   <GameFlag id={id} alt={state.result?'Flag of '+country.name:'National flag to identify'}/>
   {state.result?<><div className="game-feedback" role="status"><strong className={state.result.correct?'game-positive':'game-negative'}>{state.result.correct?'Country conquered!':'Not conquered yet.'}</strong><p>{country.name}{state.result.correct?'':' will return later.'}</p></div><button className="submit" onClick={()=>update(conquestNext)}>{state.queue.length?'Next country':'See results'} <Icon name="next" size={18}/></button></>:<>
    <form className="game-entry" onSubmit={e=>{e.preventDefault();if(!e.nativeEvent.isComposing)answer();}}><input aria-label="Country name" value={guess} onChange={e=>setGuess(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Enter country name…" maxLength={120}/><button className="submit" type="submit" disabled={!guess.trim()}>Check</button></form>
    <button className="hint-button" onClick={()=>answer(true)}>Skip country</button>
   </>}
  </section>}
  <ConquestMap claimed={state.claimed}/>
  <p className="game-caption">Name every flag to colour in the world. Incorrect or skipped countries return at the end of the queue. Capitalisation and accents are flexible.</p>
 </div>;
}
export default function Games({kind,epoch,navigate,onClose}){
 const titles={spot:'Spot the difference',conquer:'Conquer the world'};
 return <Screen title={titles[kind]??'Games'} screen="games" navigate={navigate} onClose={onClose}>
  {kind&&titles[kind]?<><button className="hint-button game-back" onClick={()=>navigate('games')}>← All games</button>{kind==='spot'?<Spot key={'spot-'+epoch} epoch={epoch}/>:<Conquer key={'conquer-'+epoch} epoch={epoch}/>}</>:<div className="game-menu">
   {[['spot','compare','Spot the difference','Ten pairs of similar flags. Learn the subtle differences.'],['conquer','globe','Conquer the world','Identify all 195 countries and fill a grey world map with colour.']].map(([id,icon,title,description])=><button className="game-menu-card" key={id} onClick={()=>navigate('games/'+id)}><Icon name={icon} size={34}/><span><strong>{title}</strong><small>{description}</small></span><Icon name="next" size={20}/></button>)}
  </div>}
 </Screen>;
}
