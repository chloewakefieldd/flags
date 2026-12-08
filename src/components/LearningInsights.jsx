import React,{useEffect,useState} from 'react';
import countries from '../countries.json';
import {preloadCountryOutline} from '../SatelliteMap';
import {RegionalMap} from './RegionalMap';
import {CountryOutline} from './Clues';
import {missedResults} from '../engine/decks';
import {isDue,retentionLevel,regionOf} from '../learning';
const byId=new Map(countries.map(c=>[c.id,c]));
const labels={unseen:'Unseen',review:'Due for review',learning:'Learning',mastered:'Mastered'};
const colours={unseen:'#a6adb0',review:'#e0a03b',learning:'#66a7d9',mastered:'#389866'};
function status(entry){
  return !entry?'unseen':isDue(entry)?'review':retentionLevel(entry)>=4?'mastered':'learning';
}
export function MasteryMap({pool,entries,navigate}){
  const [paths,setPaths]=useState({});
  const [selected,setSelected]=useState('');
  useEffect(()=>{
    let active=true;
    // Small batches avoid a burst of 195 simultaneous requests.
    (async()=>{for(let i=0;i<pool.length&&active;i+=12){
      const batch=await Promise.all(pool.slice(i,i+12).map(async c=>[c.id,await preloadCountryOutline(c.id)]));
      if(active)setPaths(old=>({...old,...Object.fromEntries(batch)}));
    }})();
    return ()=>{active=false;};
  },[pool.map(c=>c.id).join(',')]);
  const chosen=pool.find(c=>c.id===selected);
  return <div className="learning-map">
    <svg viewBox="0 0 360 180" role="group" aria-label="Country learning status map">
      <image href="/geography/earth.webp" width="360" height="180" preserveAspectRatio="none"/>
      {pool.map(c=><g key={c.id} fill={colours[status(entries[c.id])]} stroke="#202b2b" strokeWidth=".35" fillRule="evenodd" onClick={()=>setSelected(c.id)}>
        {paths[c.id]&&<path d={paths[c.id]} opacity=".9"><title>{c.name}: {labels[status(entries[c.id])]}</title></path>}
        {(!paths[c.id]||c.area<65000)&&<circle cx={c.point[0]} cy={c.point[1]} r="1.7"><title>{c.name}: {labels[status(entries[c.id])]}</title></circle>}
      </g>)}
      {chosen&&<circle cx={chosen.point[0]} cy={chosen.point[1]} r="3.1" fill="none" stroke="white" strokeWidth=".9" pointerEvents="none"/>}
    </svg>
    <div className="learning-legend">{Object.entries(labels).map(([id,label])=><span key={id}><i style={{background:colours[id]}}/>{label} ({pool.filter(c=>status(entries[c.id])===id).length})</span>)}</div>
    <label className="setting-field">Inspect country<select value={chosen?.id??''} onChange={e=>setSelected(e.target.value)}><option value="">Choose a country</option>{pool.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    {chosen&&<div className="insight-row"><span><strong>{chosen.name}</strong> · {labels[status(entries[chosen.id])]} · Retention {retentionLevel(entries[chosen.id])}/5</span><button className="hint-button" onClick={()=>navigate('explore/'+chosen.id)}>Explore country</button></div>}
    <small>Countries due for review take priority over their mastery colour. Small countries use location markers.</small>
  </div>;
}
export function History({days,limit=14}){
  const rows=Object.entries(days??{}).sort(([a],[b])=>a.localeCompare(b)).slice(-limit);
  if(!rows.length)return <p>No dated practice yet. Earlier totals are preserved; new sessions will populate this history.</p>;
  return <div className="learning-history">
    <p>Last {rows.length} active UTC days · all regions for this skill.</p>
    {rows.map(([date,entry])=>{const accuracy=Math.round(100*entry.clean/entry.rounds);return <div className="history-row" key={date}><span>{date.slice(5)}</span><div className="history-track" role="img" aria-label={accuracy+'% unassisted accuracy'}><div style={{width:accuracy+'%'}}/></div><strong>{accuracy}%</strong><small>{entry.rounds} rounds · {entry.mastered} mastered</small></div>;})}
  </div>;
}
const pairNotes={
  'ro-td':'Compare the blue stripes: the shades differ subtly, so location is often a more reliable clue.',
  'id-mc':'Both use red over white. Monaco traditionally has a squarer flag.',
  'id-pl':'Indonesia has red above white; Poland has white above red.',
  'ie-ci':'Ireland has green on the hoist side; Côte d’Ivoire has orange on the hoist side.',
  'au-nz':'Australia has a large Commonwealth Star and white stars; New Zealand has four red stars edged in white.',
  'qa-bh':'Qatar uses maroon and nine serrations; Bahrain uses red and five.',
  'nl-lu':'Luxembourg generally uses a lighter blue than the Netherlands.',
  'co-ve':'Venezuela has an arc of stars; Colombia has no stars.',
  'jp-bd':'Japan has a red circle on white; Bangladesh has a red circle on green.'
};
export function ClueComparison({target,otherIds=[],clue,onPair}){
  const [open,setOpen]=useState(false);
  const others=[...new Set(otherIds)].filter(id=>id!==target.id&&byId.has(id)).map(id=>byId.get(id));
  if(!others.length)return null;
  return <details className="flag-comparison" onToggle={e=>setOpen(e.currentTarget.open)}><summary>Compare with {others.length===1?others[0].name:'confused countries'}</summary>
    {open&&others.map(other=><div key={other.id}>
      {(clue==='map'||clue==='locate'||clue==='worldlocate'||clue==='both')&&<RegionalMap target={target} other={other}/>}
      {clue==='outline'&&<div className="comparison-grid">{[target,other].map(c=><figure key={c.id}><CountryOutline country={c}/><figcaption>{c.name}</figcaption></figure>)}</div>}
      {['flag','reverse','both'].includes(clue)&&<><div className="comparison-grid">{[target,other].map(c=><figure key={c.id}><img src={'/flags/'+c.id+'.svg'} alt={c.name+' flag'}/><figcaption>{c.name} · {regionOf(c.id)}</figcaption></figure>)}</div>
      <p>{pairNotes[target.id+'-'+other.id]??pairNotes[other.id+'-'+target.id]??'Look for differences in colours, stripe order, symbols and geographical region.'}</p></>}
      {onPair&&<button className="hint-button" onClick={()=>onPair(target.id,other.id,clue)}>Practise this pair</button>}
    </div>)}
  </details>;
}
export function ConfusionReview({entries,clue,onPair}){
  const pairs=Object.entries(entries).filter(([id,e])=>byId.has(id)&&Object.keys(e.confusions??{}).length).sort(([,a],[,b])=>Object.values(b.confusions).reduce((n,x)=>n+x,0)-Object.values(a.confusions).reduce((n,x)=>n+x,0)).slice(0,8);
  return pairs.length?<section><h2>Frequently confused countries</h2>{pairs.map(([id,e])=><ClueComparison clue={clue} key={id} target={byId.get(id)} otherIds={Object.keys(e.confusions)} onPair={onPair}/>)}</section>:null;
}
export function SessionReview({results,onReview,clue,onPair}){
  const known=results.filter(r=>typeof r.clean==='boolean');
  if(!results.length)return null;
  const clean=known.filter(r=>r.clean).length;
  const review=missedResults(results);
  return <div className="session-review">
    {known.length>0&&<p><strong>{Math.round(100*clean/known.length)}%</strong> unassisted accuracy · {clean}/{known.length} recorded rounds.</p>}
    {review.length>0&&<><details><summary>{review.length} countries to revisit</summary><ul className="stats-list">{review.map(r=><li key={r.id}><span>{r.name}<small>{r.outcome==='correct'?'Answered with assistance':r.answer||r.outcome}</small>{byId.has(r.id)&&<ClueComparison clue={r.question?.clue??clue} target={byId.get(r.id)} otherIds={r.confusions} onPair={onPair?(a,b,c)=>onPair(a,b,c,r.question?.mode):undefined}/>}</span></li>)}</ul></details><button className="hint-button" onClick={onReview}>Retry {review.length===1?'this country':'these '+review.length+' countries'}</button></>}
  </div>;
}
