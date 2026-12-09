import React,{useEffect,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {SatelliteMap} from '../SatelliteMap';
import {normaliseSearch,regions,regionOf,clueNames,skillKey,retentionLevel} from '../learning';
import {Screen,useViewState} from './Screen';
import population from '../country-population.json';
import {flagFactSource} from '../flag-fact-sources';
export default function Explorer({stats,settings,mode,onClose,navigate,countryId,onFocus}){
  const [query,setQuery]=useViewState('explorer','query','');
  const [region,setRegion]=useViewState('explorer','region','World');
  const [facts,setFacts]=useState(null);
  useEffect(()=>{if(countryId&&!facts){let live=true;import('../flag-facts.json').then(m=>{if(live)setFacts(m.default);}).catch(()=>{});return ()=>{live=false;};}},[countryId,facts]);
  const selected=countries.find(c=>c.id===countryId)??null;
  const setSelected=country=>navigate(country?'explore/'+country.id:'explore');
  const list=countries.filter(c=>(region==='World'||regionOf(c.id)===region)&&normaliseSearch(c.name).includes(normaliseSearch(query.trim())));
  const skills=selected?['flag','map','locate','reverse'].map(clue=>{
    const method=['locate','reverse'].includes(clue)?'choice':mode;
    const entry=stats.skills[skillKey({clue},method)]?.[selected.id];
    return {clue,method,entry,level:retentionLevel(entry)};
  }):[];
  const weakest=skills.slice().sort((a,b)=>a.level-b.level||((a.entry?.first??0)/Math.max(1,a.entry?.rounds??0))-((b.entry?.first??0)/Math.max(1,b.entry?.rounds??0))||((a.entry?.rounds??0)-(b.entry?.rounds??0)))[0];
  return <Screen title="Country explorer" onClose={onClose} navigate={navigate} screen="explore">
    {selected?<div className="explorer-detail">
      <button className="hint-button" onClick={()=>setSelected(null)}>Back to countries</button>
      <h3>{selected.name}</h3><p>{regionOf(selected.id)} · {selected.area.toLocaleString('en-GB')} km²</p>
      <div className="explorer-flag"><img src={'/flags/'+selected.id+'.svg'} alt={selected.name+' flag'}/></div>
      <SatelliteMap key={selected.id} country={selected}/>
      <section className="explorer-country-facts"><h3>Country facts</h3>
        {facts?.[selected.id]?.filter(f=>f.topic==='Capital').map(f=><p key={f.topic}>{f.text} <small><a href={flagFactSource(f.source).url} target="_blank" rel="noreferrer">Source</a></small></p>)}
        {population[selected.id]?<p>Population: approximately {population[selected.id].value.toLocaleString('en-GB')} ({population[selected.id].year}) · <a href={population[selected.id].source==='vatican'?'https://www.vaticanstate.va/en/state-and-government/general-informations/population.html':'https://data.worldbank.org/indicator/SP.POP.TOTL'} target="_blank" rel="noreferrer">{population[selected.id].source==='vatican'?'Vatican City State':'World Bank'}</a></p>:<p>Population estimate unavailable in the World Bank dataset.</p>}
        {facts?.[selected.id]?.filter(f=>['Symbolism','Flag history','Design details'].includes(f.topic)).map(f=><div key={f.topic}><strong>{f.topic}</strong><p>{f.text}</p><small><a href={flagFactSource(f.source).url} target="_blank" rel="noreferrer">Source: {flagFactSource(f.source).label}</a></small></div>)}
      </section>
      <h3>Learning progress</h3>
      <ul className="stats-list">{skills.map(({clue,method,entry,level})=><li key={clue}><span>{clueNames[clue]}<small>{clue==='locate'?'Map selection':method==='type'?'Typed':'Multiple choice'} · {entry?.rounds??0} rounds</small></span><span>Retention {level}/5<small>{entry?'Familiarity '+entry.level+'/5':'Not practised'}</small></span></li>)}</ul>
      <button className="submit" onClick={()=>onFocus(selected.id,weakest.clue,weakest.method)}>Practise weakest skill · {clueNames[weakest.clue]}</button>
    </div>:<>
      <label className="setting-field">Search countries<input aria-label="Search countries" placeholder="Search countries…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label className="setting-field">Region<select aria-label="Explorer region" value={region} onChange={e=>setRegion(e.target.value)}>{['World',...Object.keys(regions)].map(r=><option key={r}>{r}</option>)}</select></label>
      <p>{list.length} countries</p>
      <ul className="explorer-list">{list.map(c=><li key={c.id}><button onClick={()=>setSelected(c)}><img loading="lazy" src={'/flags/'+c.id+'.svg'} alt=""/><span>{c.name}<small>{regionOf(c.id)}</small></span><Icon name="next" size={16}/></button></li>)}</ul>
    </>}
  </Screen>;
}

