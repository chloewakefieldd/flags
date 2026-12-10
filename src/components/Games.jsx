import React,{memo,useEffect,useLayoutEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {Screen} from './Screen';
import {Flag} from './Clues';
import './Games.css';
import {SatelliteMap,preloadCountryOutline} from '../SatelliteMap';
import {mapFrame,projectedFrame,mapVerticalStretch,wrapLongitude,markerRadius} from '../engine/game-map';
import {flexibleMatch,regionOf} from '../learning';
import {readLedger} from '../storage/ledger';
import {newRunId,otherGameResult,readGameResults,saveGameResult,bestResult,missedCountries} from '../engine/game-results';
import {useGameKeys} from '../hooks/useGameKeys';
import {Multiplayer} from './Multiplayer';
import {aroundFriendsTitle} from '../engine/world-friends';
import {aroundTitle,aroundPool,GAME_KEYS,newSpot,spotRound,spotScore,spotAnswered,spotStreaks,spotAnswer,spotNext,pairNote,newAroundTheWorld,aroundTheWorldMode,aroundTheWorldAnswer,aroundTheWorldNext,readGame,writeGame} from '../engine/games';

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
  const result=otherGameResult(kind,next);
  const ok=writeGame(kind,epoch,next)&&(!result||saveGameResult(epoch,result,countries));failed.current=!ok;setWarning(!ok);
 }
 useEffect(()=>{
  const existing=readGame(kind,epoch,countries);
  if(existing){const next=existing.runId?existing:{...existing,runId:newRunId()};publish(next);if(!existing.runId)save(next);}else save(current.current);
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
function GameHeader({children,help,actions}){
 return <div className="game-header"><div className="game-metrics">{children}</div><div className="game-header-actions">
  {actions}
  {help&&<details className="game-help"><summary aria-label="How to play"><Icon name="help" size={18}/><span>How to play</span></summary><div className="game-help-content"><strong>How to play</strong><p>{help}</p></div></details>}
  </div></div>;
}
function GameFlag({id,alt=''}){return <div className="game-flag"><Flag country={byId.get(id)} alt={alt}/></div>;}
function MapStyleSwitch({style,onChange}){
 return <div className="mode-switch map-style-switch" role="group" aria-label="Map style">{[['nasa','NASA','globe'],['flat','Flat','map']].map(([id,label,icon])=><button key={id} type="button" aria-label={label+' map'} aria-pressed={style===id} onClick={()=>onChange(id)}><Icon name={icon} size={16}/>{label}</button>)}</div>;
}
function Spot({epoch}){
 const [state,update,warning]=useGame('spot',epoch);
 const round=spotRound(state),review=state.review,picked=review?state.answers.at(-1):null,correct=picked===round?.target;
 const answered=spotAnswered(state),score=spotScore(state),{streak,best}=spotStreaks(state);
 const roundIndex=state.answers.length-(review?1:0);
 const next=()=>update(s=>spotNext(s,countries));
 const answer=id=>update(s=>s.runId===state.runId?spotAnswer(s,state.answers.length,id):s);
 useGameKeys(key=>{if(!round)return false;if(review&&key==='enter'){next();return true;}const i=['a','b'].indexOf(key);if(!review&&i>=0){answer(round.choices[i]);return true;}return false;});
 return <div className="game-content spot-content">
  <GameHeader help="Choose the correct flag with A or B. Enter continues after reviewing the answer. Skipped pairs do not count towards accuracy. Keep playing as long as you like."><span className="around-the-world-count"><strong>{score}<small> / {answered}</small></strong><span>Correct answers</span></span><span className="around-the-world-metric"><strong>{answered?Math.round(score/answered*100)+'%':'—'}</strong><span>Accuracy</span></span><span className="around-the-world-metric"><strong>{streak}</strong><span>Streak</span></span><span className="around-the-world-metric"><strong>{best}</strong><span>Best streak</span></span></GameHeader>
  <GameWarning warning={warning}/>
  {round&&<div className="spot-layout">
   <section className="game-panel spot-question">
    <h2 className="game-question"><span>Which is the flag of</span><strong>{byId.get(round.target).name}?</strong></h2>
    <div className="game-pair" data-review={review} role="group" aria-label="Choose the correct flag">
     {round.choices.map((id,i)=><button key={i} className={'game-option'+(review?(id===round.target?' game-correct':id===picked?' game-incorrect':''):'')} disabled={review} aria-label={review?byId.get(id).name+(id===round.target?', correct answer':id===picked?', your answer':''):'Flag '+(i?'B':'A')} onClick={()=>answer(id)}>
      <GameFlag id={id}/><span className="spot-option-label"><span className="around-the-world-letter">{i?'B':'A'}</span><span className="spot-reveal-name" aria-hidden={!review}>{byId.get(id).name}</span>{review&&(id===round.target||id===picked)&&<Icon name={id===round.target?'check':'close'} size={18}/>}</span>
     </button>)}
    </div>
    <div className="spot-review">
     <div className="game-feedback" role="status" aria-atomic="true"><div className="spot-reveal-feedback" data-visible={review} aria-hidden={!review}><strong className={correct?'game-positive':picked===null?'':'game-negative'}>{correct?'Correct!':picked===null?'Skipped':'Not quite.'}</strong><p>{pairNote(round.choices)}</p></div></div>
     {review?<button className="submit" onClick={next}>Next pair <Icon name="next" size={18}/></button>:<button className="hint-button" onClick={()=>answer(null)}>Skip pair <Icon name="next" size={18}/></button>}
    </div>
   </section>
   <section className="game-panel spot-map" aria-label="Country location">
    <SatelliteMap key={state.runId+'-'+roundIndex} country={byId.get(round.target)} autoFrame/>
   </section>
  </div>}
 </div>;
}
const regions=['Africa','Asia','Europe','North America','South America','Oceania'];
// The resting and animated foreground layers share identical geography.
function WorldCountryShapes({country,path,centre,scale,stretch}){
 const marker=markerRadius(path,scale);
 const cx=wrapLongitude(country.point[0],centre),cy=country.point[1];
 return <>
  {path&&[-360,0,360].map(x=><path key={x} d={path} transform={'translate('+x+' 0)'} vectorEffect="non-scaling-stroke"/>)}
  {marker>0&&<circle className="country-marker" cx={cx} cy={cy} r={marker} transform={stretch===1?undefined:'translate('+cx+' '+cy+') scale(1 '+(1/stretch)+') translate('+(-cx)+' '+(-cy)+')'} vectorEffect="non-scaling-stroke"/>}
 </>;
}
// Reuse the already loaded country outlines for the mini maps, not an
// approximate percentage fill. Their dimensions match the old region icons.
function RegionProgressMap({region,pool,paths,won}){
 // Focus the small European icon on the mainland and Iceland, avoiding
 // the remote Arctic islands that make the silhouette look fragmented.
 const frame=region==='Europe'?[153,15,91,47]:mapFrame(region),offsets=region==='North America'||region==='Oceania'?[-360,0,360]:[0];
 const id=React.useId(),fadeId=id+'-fade',gradientId=id+'-gradient',edge=frame[0]+frame[2];
 return <svg className="region-icon region-progress-map" viewBox={frame.join(' ')} width="64" height="44" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
  {region==='Europe'&&<defs><linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={edge-5} x2={edge} y1="0" y2="0"><stop offset="0" stopColor="white"/><stop offset="1" stopColor="black"/></linearGradient><mask id={fadeId} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]}><rect x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]} fill={'url(#'+gradientId+')'}/></mask></defs>}
  {pool.map(country=><g key={country.id} mask={region==='Europe'&&country.id==='ru'?'url(#'+fadeId+')':undefined} data-region-country={country.id} data-identified={won.has(country.id)} fill={won.has(country.id)?'var(--around-the-world-won)':'var(--around-the-world-unwon)'} stroke="currentColor" strokeWidth=".4" fillRule="evenodd" strokeLinejoin="round">
   {paths[country.id]&&offsets.map(x=><path key={x} d={paths[country.id]} transform={'translate('+x+' 0)'} vectorEffect="non-scaling-stroke"/>)}
  </g>)}
 </svg>;
}
const AroundTheWorldMap=memo(function AroundTheWorldMap({claimed,region='World',mapStyle='nasa',owners=null,target=null,onCountry=null}){
 const pool=React.useMemo(()=>aroundPool(countries,region),[region]);
 const regional=region!=='World';
 const frame=mapFrame(region),centre=frame[0]+frame[2]/2;
 const projected=React.useMemo(()=>projectedFrame(region),[region]),stretch=mapVerticalStretch(region);
 const projection=stretch===1?undefined:'translate(0 '+(frame[1]*(1-stretch))+') scale(1 '+stretch+')';
 const mapId=React.useId(),clipId=mapId+'-clip',fadeId=mapId+'-fade',gradientId=mapId+'-gradient';
 const clip='url(#'+clipId+')',fade=region==='Europe'?'url(#'+fadeId+')':undefined;
 const edge=frame[0]+frame[2];
 const svgRef=useRef(null);
 const [scale,setScale]=useState(1);
 useLayoutEffect(()=>{
  const svg=svgRef.current;
  const measure=()=>{const {width,height}=svg.getBoundingClientRect();const next=Math.min(width/projected[2],height/projected[3]);if(next>0)setScale(next);};
  measure();const observer=new ResizeObserver(measure);observer.observe(svg);return ()=>observer.disconnect();
 },[projected]);
 const latest=claimed.at(-1);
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
  (async()=>{for(let i=0;i<pool.length&&active;i+=12){
   const batch=await Promise.all(pool.slice(i,i+12).map(async c=>[c.id,await preloadCountryOutline(c.id)]));
   if(active)setPaths(old=>({...old,...Object.fromEntries(batch)}));
  }})();
  return ()=>{active=false;};
 },[pool]);
 const won=new Set(claimed);
 return <section className="game-panel around-the-world-map" data-region={region} data-map-style={mapStyle} style={{'--overview-projected-height':projected[3],'--overview-projected-width':projected[2]}} aria-label={regional?region+' map and progress':'World map and regional progress'}>
  <div className="around-the-world-map-visual" role="group" aria-label={regional?region+' map':'World map'}>
  <div className="around-the-world-map-frame">
  <svg ref={svgRef} className="around-the-world-world-svg" viewBox={projected.join(' ')} width="360" height="210" preserveAspectRatio="xMidYMid meet" role={onCountry?'group':'img'} aria-label={claimed.length+' of '+pool.length+' countries identified on the '+(regional?region:'world')+' map'}>
   <defs>
    <clipPath id={clipId} clipPathUnits="userSpaceOnUse"><rect x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]} rx={mapStyle==='nasa'?4/scale:0} ry={mapStyle==='nasa'?4/(scale*stretch):0}/></clipPath>
    {region==='Europe'&&<><linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1={edge-5} x2={edge} y1="0" y2="0"><stop offset="0" stopColor="white"/><stop offset="1" stopColor="black"/></linearGradient><mask id={fadeId} maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]}><rect x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]} fill={'url(#'+gradientId+')'}/></mask></>}
   </defs>
   <rect x={projected[0]} y={projected[1]} width={projected[2]} height={projected[3]} fill="var(--raised)"/>
   {mapStyle==='nasa'&&<g data-nasa-imagery="" transform={projection} clipPath={clip} aria-hidden="true">
     {[-360,0,360].map(offset=><image key={offset} href="/geography/earth.webp" x={offset} y="0" width="360" height="180" preserveAspectRatio="none"/>)}
   </g>}
   {pool.map(c=><g key={c.id} transform={projection} clipPath={clip} mask={c.id==='ru'?fade:undefined} data-country={c.id} data-claimed={won.has(c.id)} fill={won.has(c.id)?owners?.[c.id]??'var(--around-the-world-won)':c.id===target?'#ffd285':'var(--around-the-world-unwon)'} {...(onCountry&&won.has(c.id)?{role:'button',tabIndex:0,'aria-label':c.name,onClick:()=>onCountry(c.id),onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onCountry(c.id);}}}: {})} stroke="var(--around-the-world-border)" strokeWidth=".28" strokeLinejoin="round" fillRule="evenodd">
    <title>{c.name}: {won.has(c.id)?'Identified':'Remaining'}</title>
    <WorldCountryShapes country={c} path={paths[c.id]} centre={centre} scale={scale} stretch={stretch}/>
   </g>)}
   {/* The final SVG layer is painted over every country, including during
       fade-out. No duplicate semantic country nodes or hit targets. */}
   <g className="around-the-world-hit-layer" transform={projection} clipPath={clip} aria-hidden="true" pointerEvents="none">
    {highlights.filter(id=>won.has(id)).map(id=><g key={id} mask={id==='ru'?fade:undefined} data-highlight-country={id} data-highlighted="true" className="around-the-world-hit" style={owners?.[id]?{'--around-the-world-won':owners[id]}:undefined} fillRule="evenodd" strokeLinejoin="round" strokeLinecap="round" onAnimationEnd={event=>{if(event.target===event.currentTarget&&event.animationName==='around-the-world-hit')finishHighlight(id);}}>
     <WorldCountryShapes country={byId.get(id)} path={paths[id]} centre={centre} scale={scale} stretch={stretch}/>
    </g>)}
   </g>
  </svg>
  {mapStyle==='nasa'&&<span className="around-the-world-imagery-credit">NASA Blue Marble</span>}
  </div>
  <div className="game-legend" aria-label="Map legend"><span><i className="identified-swatch" aria-hidden="true" style={owners?{background:'linear-gradient(90deg,#e45756,#438bea,#36a36c,#a66cda)'}:undefined}/>{owners?'Claimed':'Identified'}</span><span><i className="remaining-swatch" aria-hidden="true"/>Remaining</span></div>
  </div>
  {!regional&&<div className="around-the-world-regional" role="group" aria-label="Regional progress">
  <div className="game-regions">{regions.map(region=>{
   const pool=countries.filter(c=>regionOf(c.id)===region),count=pool.filter(c=>won.has(c.id)).length;
   return <div className="around-the-world-region-card setting-option-body" key={region} data-region={region} data-complete={count===pool.length} aria-label={region+': '+count+' of '+pool.length+' countries identified'}>
    <RegionProgressMap region={region} pool={pool} paths={paths} won={won}/>
    <span className="around-the-world-region-name">{region}</span>
    <strong className="around-the-world-region-count" data-has-progress={count>0}>{count}<span> / {pool.length}</span></strong>
   </div>;
  })}</div>
  </div>}
 </section>;
// Game state is read from storage before each update, so the same claims can
// arrive as a new array. Only a change to the ordered claims affects the map.
},(previous,next)=>previous.owners===next.owners&&previous.target===next.target&&previous.onCountry===next.onCountry&&previous.region===next.region&&previous.mapStyle===next.mapStyle&&previous.claimed.length===next.claimed.length&&previous.claimed.every((id,index)=>id===next.claimed[index]));
function AroundTheWorld({epoch}){
 const [state,update,warning]=useGame('aroundtheworld',epoch);
 const region=state.region??'World',pool=React.useMemo(()=>aroundPool(countries,region),[region]),title=aroundTitle(region);
 const guess=state.guess??'',mapStyle=state.mapStyle??'nasa';
 const id=state.result?.id??state.queue[0],country=byId.get(id),finished=!state.queue.length&&!state.result;
 const mode=state.mode??'type',percent=state.claimed.length===pool.length?'100':(state.claimed.length/pool.length*100).toFixed(1);
 function answer(skip=false,picked=null){
  if(!country||state.result||(!skip&&!picked&&!guess.trim()))return;
  update(s=>aroundTheWorldAnswer(s,id,!skip&&(picked?picked===id:flexibleMatch(guess,country.name)),picked));
 }
 function restart(){update(s=>aroundTheWorldMode({...newAroundTheWorld(countries,Math.random,s.region??'World'),mapStyle:s.mapStyle??'nasa'},s.mode??'type',countries));}
 function next(){update(s=>aroundTheWorldNext(s,countries));}
 useGameKeys(key=>{if(finished)return false;if(state.result&&key==='enter'){next();return true;}const index=['a','b','c','d'].indexOf(key);if(!state.result&&mode==='choice'&&index>=0&&state.options?.[index]){answer(false,state.options[index]);return true;}return false;});
 return <div className="game-content around-the-world-content">
  <GameHeader actions={<MapStyleSwitch style={mapStyle} onChange={style=>update(s=>(s.mapStyle??'nasa')===style?s:{...s,mapStyle:style})}/>} help={`Identify all ${pool.length} countries to colour in the map. Switch between the flat map and NASA satellite imagery using the map-style selector. Incorrect or skipped countries return to the end of the queue. In typing mode, capitalisation and accents are flexible. Use A–D for choices, Enter for the next country, or Tab to reach the skip button.`}><span className="around-the-world-count"><strong>{state.claimed.length}<small> / {pool.length}</small></strong><span>Countries identified</span></span><span className="around-the-world-metric"><strong>{percent}%</strong><span>Complete</span></span><span className="around-the-world-metric"><strong>{state.misses}</strong><span>Mistakes</span></span></GameHeader>
  <GameWarning warning={warning}/>
  <div className="around-the-world-layout" data-region={region}>
  {finished?<section className="game-panel game-complete around-the-world-question" role="status"><Icon name="globe" size={36}/><h2>{title} complete!</h2><p>All {pool.length} countries with {state.misses} mistakes.</p><GameResultDetails kind="aroundtheworld" state={state} epoch={epoch}/><button className="submit" onClick={restart}>Play again</button></section>:country&&<section className="game-panel around-the-world-question" data-mode={mode} aria-label="Name the country">
   <div className="around-the-world-flag-panel"><GameFlag id={id} alt={state.result?'Flag of '+country.name:'National flag to identify'}/></div>
   <div className="around-the-world-controls" data-mode={mode} role="group" aria-label="Answer controls">
   <div className="mode-switch" role="group" aria-label="Around the world answer mode">
    <button aria-pressed={mode==='type'} disabled={!!state.result} onClick={()=>update(s=>aroundTheWorldMode(s,'type',countries))}><Icon name="keyboard" size={18}/>Type answer</button>
    <button aria-pressed={mode==='choice'} disabled={!!state.result} onClick={()=>update(s=>aroundTheWorldMode(s,'choice',countries))}><Icon name="grid" size={18}/>Multiple choice</button>
   </div>
   <div className="around-the-world-answer" data-mode={mode}>
    {mode==='choice'&&<div className="around-the-world-choices" role="group" aria-label="Country choices">
     {(state.options??[]).map((option,index)=><button key={option} data-choice={option} disabled={!!state.result} className={state.result?(option===id?'game-correct':option===state.result.picked?'game-incorrect':''):''} onClick={()=>answer(false,option)}><span className="around-the-world-letter">{'ABCD'[index]}</span><span>{byId.get(option).name}</span><span className="around-the-world-choice-result" aria-hidden="true">{state.result&&(option===id||option===state.result.picked)&&<Icon name={option===id?'check':'close'} size={17}/>}</span></button>)}
    </div>}
    {mode==='type'&&<form className="game-entry" onSubmit={event=>{event.preventDefault();if(!event.nativeEvent.isComposing)answer();}}><input aria-label="Country name" value={state.result?country.name:guess} readOnly={!!state.result} onKeyDown={event=>{if(state.result&&event.key==='Enter'&&!event.isComposing){event.preventDefault();next();}}} className={state.result?(state.result.correct?'game-correct':'game-incorrect'):''} onChange={event=>{const guess=event.target.value;update(s=>s.result?s:{...s,guess});}} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Enter country name…" maxLength={120}/><button className="submit" type="submit" disabled={!!state.result||!guess.trim()}>Check</button></form>}
    <div className="game-feedback around-the-world-feedback">
     <div className="around-the-world-feedback-message" role="status" aria-atomic="true" data-result={state.result?(state.result.correct?'correct':'incorrect'):undefined}>{state.result&&<strong className={state.result.correct?'game-positive':'game-negative'}><Icon name={state.result.correct?'check':'close'} size={18}/><span>{state.result.correct?'Correct!':'Answer: '+country.name}</span></strong>}</div>
    </div>
   </div>
   <div className="around-the-world-actions" data-reviewed={!!state.result}>{state.result?<button className="submit around-the-world-next" onClick={next}>{state.queue.length?'Next country':'See results'} <Icon name="next" size={18}/></button>:<button className="hint-button around-the-world-skip" onClick={()=>answer(true)}>Skip country <Icon name="next" size={18}/></button>}</div>
   </div>
  </section>}
  <AroundTheWorldMap key={region} region={region} claimed={state.claimed} mapStyle={mapStyle}/>
  </div>
  </div>;
}
function GameResultDetails({kind,state,epoch}){
 const current=otherGameResult(kind,state),best=bestResult(readGameResults(epoch,countries),kind,current?.group);
 const missed=missedCountries(current?[current]:[]);
 return <><div className="result-summary"><span>{kind==='spot'?'Personal best':'Fewest mistakes (same answer mode)'} <strong>{kind==='spot'?Math.max(spotScore(state),best?.correct??0)+'/'+state.deck.length:Math.min(state.misses,best?.mistakes??state.misses)}</strong></span><span>Needs review <strong>{missed.length}</strong></span></div>{missed.length>0&&<details className="result-mistakes"><summary>Review mistakes</summary><ul className="stats-list">{missed.map(([id,n])=><li key={id}><span>{byId.get(id)?.name}</span><strong>{n}</strong></li>)}</ul></details>}</>;
}
export default function Games({kind,epoch,navigate,onClose,room}){
 const titles={worldfriends:aroundFriendsTitle(room?.view?.settings?.region),friends:'Quiz with Friends',spot:'Similar flags',aroundtheworld:aroundTitle(readGame('aroundtheworld',epoch,countries)?.region)};
 return <Screen title={titles[kind]} screen="games" wide={true} navigate={navigate} onClose={onClose}>
  {['friends','worldfriends'].includes(kind)?<Multiplayer room={room} WorldMap={AroundTheWorldMap}/>:kind==='spot'?<Spot key={'spot-'+epoch} epoch={epoch}/>:<AroundTheWorld key={'aroundtheworld-'+epoch} epoch={epoch}/>}
 </Screen>;
}
