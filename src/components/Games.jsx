import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {Screen} from './Screen';
import {Flag} from './Clues';
import {RegionIcon} from './RegionIcon';
import './Games.css';
import {preloadCountryOutline} from '../SatelliteMap';
import {flexibleMatch,regionOf} from '../learning';
import {readLedger} from '../storage/ledger';
import {GAME_KEYS,newSpot,spotRound,spotScore,spotAnswer,spotNext,pairNote,newAroundTheWorld,aroundTheWorldMode,aroundTheWorldAnswer,aroundTheWorldNext,readGame,writeGame} from '../engine/games';

const byId=new Map(countries.map(c=>[c.id,c]));
const make={spot:()=>newSpot(countries),aroundtheworld:()=>newAroundTheWorld(countries)};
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
function GameHeader({children,onRestart,finished=false,help}){
 return <div className="game-header"><div className="game-metrics">{children}</div><div className="game-header-actions">
  {help&&<details className="game-help"><summary aria-label="How to play"><Icon name="help" size={18}/><span>How to play</span></summary><div className="game-help-content"><strong>How to play</strong><p>{help}</p></div></details>}
  <button className="hint-button game-restart" aria-label="New game" onClick={()=>{if(finished||window.confirm('Start a new game? Your current game will be replaced.'))onRestart();}}><Icon name="repeat" size={18}/><span>New game</span></button></div></div>;
}
function GameFlag({id,alt=''}){return <div className="game-flag"><Flag country={byId.get(id)} alt={alt}/></div>;}
function Spot({epoch}){
 const [state,update,warning]=useGame('spot',epoch);
 const round=spotRound(state),review=state.review,picked=review?state.answers.at(-1):null,correct=picked===round?.target;
 return <div className="game-content">
  <GameHeader onRestart={()=>update(()=>make.spot())} finished={!round}><span className="around-the-world-count"><strong>{spotScore(state)}<small> / {state.deck.length}</small></strong><span>Correct answers</span></span><span className="around-the-world-metric"><strong>{Math.min(state.answers.length+(review?0:1),state.deck.length)} / {state.deck.length}</strong><span>Round</span></span></GameHeader>
  <progress className="around-the-world-progress" aria-label="Rounds answered" value={state.answers.length} max={state.deck.length}/>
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
const regions=['Africa','Asia','Europe','North America','South America','Oceania'];
// Both layers use precisely the same geometry, including wrapped paths
// and the representative markers for very small countries.
function WorldCountryShapes({country,path,identified,foreground=false}){
 const vectorEffect=foreground?'non-scaling-stroke':undefined;
 return <>
  {path&&[-360,0,360].map(x=><path key={x} d={path} transform={'translate('+x+' 0)'} vectorEffect={vectorEffect}/>)}
  {(!path||country.area<65000)&&<circle cx={country.point[0]} cy={country.point[1]} r={identified?1.55:1.05} vectorEffect={vectorEffect}/>}
 </>;
}
function AroundTheWorldMap({claimed,latest}){
 const [paths,setPaths]=useState({});
 const previousLatest=useRef(latest);
 const [highlights,setHighlights]=useState([]);
 const timers=useRef(new Map());
 function finishHighlight(id){
  clearTimeout(timers.current.get(id));
  timers.current.delete(id);
  setHighlights(active=>active.filter(country=>country!==id));
 }
 // Mount the foreground before paint. Keep every successful hit above
 // the base map for its entire animation, even if the next answer is quick.
 useLayoutEffect(()=>{
  if(previousLatest.current===latest)return;
  previousLatest.current=latest;
  if(!latest){
   timers.current.forEach(timer=>clearTimeout(timer));timers.current.clear();
   setHighlights([]);return;
  }
  clearTimeout(timers.current.get(latest));
  setHighlights(active=>[...active.filter(id=>id!==latest),latest]);
  // CSS animationend removes the overlay normally. The timer also handles
  // reduced motion and interrupted animations.
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  timers.current.set(latest,setTimeout(()=>finishHighlight(latest),reduced?1650:2800));
 },[latest]);
 useEffect(()=>()=>{timers.current.forEach(timer=>clearTimeout(timer));timers.current.clear();},[]);
 useEffect(()=>{
  let active=true;
  (async()=>{for(let i=0;i<countries.length&&active;i+=12){
   const batch=await Promise.all(countries.slice(i,i+12).map(async c=>[c.id,await preloadCountryOutline(c.id)]));
   if(active)setPaths(old=>({...old,...Object.fromEntries(batch)}));
  }})();
  return ()=>{active=false;};
 },[]);
 const won=new Set(claimed);
 return <section className="game-panel around-the-world-map" aria-label="World map and regional progress">
  <div className="around-the-world-map-visual" role="group" aria-label="World map">
  <div className="around-the-world-map-frame">
  <svg className="around-the-world-world-svg" viewBox="0 0 360 156" width="360" height="210" preserveAspectRatio="none" role="img" aria-label={claimed.length+' of '+countries.length+' countries identified on the world map'}>
   <rect width="360" height="156" fill="var(--raised)"/>
   {countries.map(c=><g key={c.id} data-country={c.id} data-claimed={won.has(c.id)} fill={won.has(c.id)?'var(--around-the-world-won)':'var(--around-the-world-unwon)'} stroke="var(--around-the-world-border)" strokeWidth=".28" strokeLinejoin="round" fillRule="evenodd">
    <title>{c.name}: {won.has(c.id)?'Identified':'Remaining'}</title>
    <WorldCountryShapes country={c} path={paths[c.id]} identified={won.has(c.id)}/>
   </g>)}
   {/* The final SVG layer is painted over every country, including during
       fade-out. No duplicate semantic country nodes or hit targets. */}
   <g className="around-the-world-hit-layer" aria-hidden="true" pointerEvents="none">
    {highlights.filter(id=>won.has(id)).map(id=><g key={id} data-highlight-country={id} data-highlighted="true" className="around-the-world-hit" fillRule="evenodd" strokeLinejoin="round" strokeLinecap="round" onAnimationEnd={event=>{if(event.target===event.currentTarget&&event.animationName==='around-the-world-hit')finishHighlight(id);}}>
     <WorldCountryShapes country={byId.get(id)} path={paths[id]} identified foreground/>
    </g>)}
   </g>
  </svg>
  </div>
  <div className="game-legend" aria-label="Map legend"><span><i className="identified-swatch" aria-hidden="true"/>Identified</span><span><i className="remaining-swatch" aria-hidden="true"/>Remaining</span></div>
  </div>
  <div className="around-the-world-regional" role="group" aria-label="Regional progress">
  <div className="game-regions">{regions.map(region=>{
   const pool=countries.filter(c=>regionOf(c.id)===region),count=pool.filter(c=>won.has(c.id)).length;
   return <div className="around-the-world-region-card setting-option-body" key={region} data-region={region} data-complete={count===pool.length}>
    <RegionIcon region={region}/>
    <span className="around-the-world-region-name">{region}</span>
    <strong className="around-the-world-region-count">{count}<span> / {pool.length} countries</span></strong>
    <progress aria-label={region+' identified'} value={count} max={pool.length}/>
   </div>;
  })}</div>
  </div>
 </section>;
}
function AroundTheWorld({epoch}){
 const [state,update,warning]=useGame('aroundtheworld',epoch);
 const [guess,setGuess]=useState('');
 const id=state.result?.id??state.queue[0],country=byId.get(id),finished=!state.queue.length&&!state.result;
 const mode=state.mode??'type',percent=state.claimed.length===countries.length?'100':(state.claimed.length/countries.length*100).toFixed(1);
 useEffect(()=>setGuess(''),[id,state.result]);
 function answer(skip=false,picked=null){
  if(!country||state.result||(!skip&&!picked&&!guess.trim()))return;
  update(s=>aroundTheWorldAnswer(s,id,!skip&&(picked?picked===id:flexibleMatch(guess,country.name)),picked));
 }
 function restart(){setGuess('');update(s=>aroundTheWorldMode(make.aroundtheworld(),s.mode??'type',countries));}
 function next(){update(s=>aroundTheWorldNext(s,countries));}
 return <div className="game-content around-the-world-content">
  <GameHeader onRestart={restart} finished={finished} help="Identify all 195 countries to colour in the world. Incorrect or skipped countries return to the end of the queue. In typing mode, capitalisation and accents are flexible."><span className="around-the-world-count"><strong>{state.claimed.length}<small> / {countries.length}</small></strong><span>Countries identified</span></span><span className="around-the-world-metric"><strong>{percent}%</strong><span>Complete</span></span><span className="around-the-world-metric"><strong>{state.misses}</strong><span>Mistakes</span></span></GameHeader>
  <GameWarning warning={warning}/>
  <progress className="around-the-world-progress" aria-label="World progress" value={state.claimed.length} max={countries.length}/>
  <div className="around-the-world-layout">
  {finished?<section className="game-panel game-complete around-the-world-question" role="status"><Icon name="globe" size={36}/><h2>Around the world complete!</h2><p>All {countries.length} countries with {state.misses} mistakes.</p><button className="submit" onClick={restart}>Play again</button></section>:country&&<section className="game-panel around-the-world-question" aria-label="Name the country">
   <div className="around-the-world-flag-panel"><GameFlag id={id} alt={state.result?'Flag of '+country.name:'National flag to identify'}/></div>
   <div className="around-the-world-controls" role="group" aria-label="Answer controls">
   <div className="mode-switch" role="group" aria-label="Around the world answer mode">
    <button aria-pressed={mode==='type'} disabled={!!state.result} onClick={()=>update(s=>aroundTheWorldMode(s,'type',countries))}><Icon name="keyboard" size={18}/>Type answer</button>
    <button aria-pressed={mode==='choice'} disabled={!!state.result} onClick={()=>update(s=>aroundTheWorldMode(s,'choice',countries))}><Icon name="grid" size={18}/>Multiple choice</button>
   </div>
   <div className="around-the-world-answer" data-mode={mode}>
    {mode==='choice'&&<div className="around-the-world-choices" role="group" aria-label="Country choices">
     {(state.options??[]).map((option,index)=><button key={option} data-choice={option} disabled={!!state.result} className={state.result?(option===id?'game-correct':option===state.result.picked?'game-incorrect':''):''} onClick={()=>answer(false,option)}><span className="around-the-world-letter">{'ABCD'[index]}</span><span>{byId.get(option).name}</span><span className="around-the-world-choice-result" aria-hidden="true">{state.result&&(option===id||option===state.result.picked)&&<Icon name={option===id?'check':'close'} size={17}/>}</span></button>)}
    </div>}
    {mode==='type'&&<form className="game-entry" onSubmit={event=>{event.preventDefault();if(!event.nativeEvent.isComposing)answer();}}><input aria-label="Country name" value={state.result?country.name:guess} readOnly={!!state.result} className={state.result?(state.result.correct?'game-correct':'game-incorrect'):''} onChange={event=>setGuess(event.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Enter country name…" maxLength={120}/><button className="submit" type="submit" disabled={!!state.result||!guess.trim()}>Check</button></form>}
    <div className="game-feedback around-the-world-feedback">
     <div className="around-the-world-feedback-message" role="status" aria-atomic="true">{state.result&&<strong className={state.result.correct?'game-positive':'game-negative'}>{state.result.correct?'Correct!':'Answer: '+country.name}</strong>}</div>
    </div>
   </div>
   <div className="around-the-world-actions">{state.result?<button className="submit around-the-world-next" onClick={next}>{state.queue.length?'Next country':'See results'} <Icon name="next" size={18}/></button>:<button className="hint-button around-the-world-skip" onClick={()=>answer(true)}>Skip country <Icon name="next" size={18}/></button>}</div>
   </div>
  </section>}
  <AroundTheWorldMap claimed={state.claimed} latest={state.claimed.at(-1)}/>
  </div>
  </div>;
}
export default function Games({kind,epoch,navigate,onClose}){
 const titles={spot:'Spot the difference',aroundtheworld:'Around the world'};
 return <Screen title={titles[kind]??'Games'} screen="games" wide={kind==='aroundtheworld'} navigate={navigate} onClose={onClose} headerAction={titles[kind]?<button className="hint-button game-back" onClick={()=>navigate('games')}><Icon name="next" size={16}/>All games</button>:undefined}>
  {kind&&titles[kind]?<>{kind==='spot'?<Spot key={'spot-'+epoch} epoch={epoch}/>:<AroundTheWorld key={'aroundtheworld-'+epoch} epoch={epoch}/>}</>:<div className="game-menu">
   {[['spot','compare','Spot the difference','Ten pairs of similar flags. Learn the subtle differences.'],['aroundtheworld','globe','Around the world','Identify all 195 countries and fill a grey world map with colour.']].map(([id,icon,title,description])=><button className="game-menu-card" key={id} onClick={()=>navigate('games/'+id)}><Icon name={icon} size={34}/><span><strong>{title}</strong><small>{description}</small></span><Icon name="next" size={20}/></button>)}
  </div>}
 </Screen>;
}
