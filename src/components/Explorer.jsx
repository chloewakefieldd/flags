import React,{useEffect,useMemo,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {SatelliteMap} from '../SatelliteMap';
import {regions,regionOf,clueNames,eligible,skillKey,summary,progressBackup,parseProgressBackup,retentionLevel} from '../learning';
import {Screen} from './Screen';
export default function Explorer({stats,settings,mode,onClose,navigate,countryId}){
  const [query,setQuery]=useState('');
  const [region,setRegion]=useState('World');
  const selected=countries.find(c=>c.id===countryId)??null;
  const setSelected=country=>navigate(country?'explore/'+country.id:'explore');
  const list=countries.filter(c=>(region==='World'||regionOf(c.id)===region)&&c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <Screen title="Country explorer" onClose={onClose} navigate={navigate} screen="explore">
    {selected?<div className="explorer-detail">
      <button className="hint-button" onClick={()=>setSelected(null)}>Back to countries</button>
      <h3>{selected.name}</h3><p>{regionOf(selected.id)} · {selected.area.toLocaleString('en-GB')} km²</p>
      <div className="explorer-flag"><img src={'/flags/'+selected.id+'.svg'} alt={selected.name+' flag'}/></div>
      <SatelliteMap key={selected.id} country={selected}/>
      <p>Current skill retention: {retentionLevel(stats.skills[skillKey(settings,mode)]?.[selected.id])}/5</p>
    </div>:<>
      <label className="setting-field">Search countries<input aria-label="Search countries" placeholder="Search countries…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label className="setting-field">Region<select aria-label="Explorer region" value={region} onChange={e=>setRegion(e.target.value)}>{['World',...Object.keys(regions)].map(r=><option key={r}>{r}</option>)}</select></label>
      <p>{list.length} countries</p>
      <ul className="explorer-list">{list.map(c=><li key={c.id}><button onClick={()=>setSelected(c)}><img loading="lazy" src={'/flags/'+c.id+'.svg'} alt=""/><span>{c.name}<small>{regionOf(c.id)}</small></span><Icon name="next" size={16}/></button></li>)}</ul>
    </>}
  </Screen>;
}

