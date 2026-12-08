import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Offline} from './Offline';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {SatelliteMap,preloadCountryOutline} from '../SatelliteMap';
import {letterHint} from '../game';
import {regions,regionOf,clueNames,practiceNames,eligible,skillKey,summary,progressBackup,parseProgressBackup,retentionLevel} from '../learning';
export function Help({dialog}) {
  return <dialog ref={dialog} aria-labelledby="help-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <div className="help-body">
      <div className="help-title"><h2 id="help-title">How to play</h2><button className="icon-button" aria-label="Close help" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      <p>Identify the country from the national flag, the amber highlight on the satellite map, or both depending on your practice settings. Use the map controls, pinch on a touchscreen, or hold Ctrl or Command while scrolling over the map to take a closer look.</p>
      <h3>Type answer</h3><p>Enter the English country name and press Enter. By default, capitals, spaces, accents, hyphens and apostrophes all count. You can optionally relax case and accents in Practice settings.</p>
      <h3>Multiple choice</h3><p>Pick one of four names, or press A, B, C or D on a keyboard. You can switch modes at any time during a round.</p>
      <p>In Type answer mode, use <strong>Reveal letter</strong> for a spelling hint. Each press uncovers the next letter.</p>
      <p>Country outline uses a simplified silhouette; Select the flag displays a country name with four flag alternatives. Confused countries prioritises countries you have mistaken for one another. Set a session length to practise a fixed number of distinct countries.</p>
      <p>A correct answer moves you to a new country. After a miss, keep trying, skip, or reveal the answer. Practice settings also offers regional, adaptive and all-countries-once sessions.</p>
      <h3>Practice modes</h3><p>Adaptive practice reviews due countries first, then new countries. Extra practice is available when both queues are empty. Review mistakes revisits missed or assisted answers, or uses random practice if there are none. All countries once visits every country in the selected region. Exam mode allows one attempt per country, hides hints and reveals results only at the end. Settings and progress are saved on this device.</p>
      <details><summary>Accepted country names (195)</summary>
        <p>The set covers the 193 UN members, Palestine and Vatican City. These are the exact spellings used in both modes.</p>
        <ul className="country-list">{countries.map(c=><li key={c.id}>{c.name}</li>)}</ul>
      </details>
      <Offline/>
      <p className="credits">Satellite imagery from NASA Blue Marble. Country boundaries from Natural Earth. Flag artwork from Flagcdn. Country data from <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">Countries</a> (ODbL).</p>
    </div>
  </dialog>;
}

function Modal({dialog,title,children,onClose,className}){
  return <dialog ref={dialog} className={className} aria-label={title} onClose={onClose} onClick={event=>{if(event.target===dialog.current)dialog.current.close();}}>
    <div className="help-body">
      <div className="help-title"><h2>{title}</h2><button className="icon-button" aria-label={'Close '+title.toLowerCase()} onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      {children}
    </div>
  </dialog>;
}
export function Settings({dialog,settings,onApply}){
  const [draft,setDraft]=useState(settings);
  useEffect(()=>setDraft(settings),[settings]);
  const field=(key,label,options)=> <label className="setting-field"><span id={"setting-label-"+key}>{label}</span>
    <select {...(key==='spelling'?{'aria-label':'Typed answer spelling'}:{'aria-labelledby':"setting-label-"+key})} value={draft[key]} onChange={event=>setDraft({...draft,[key]:event.target.value})}>
      {options.map(([value,name])=><option key={value} value={value}>{name}</option>)}
    </select>
  </label>;
  return <Modal dialog={dialog} className="settings-dialog" title="Practice settings" onClose={()=>setDraft(settings)}>
    <form className="settings-form" onSubmit={event=>{event.preventDefault();onApply(draft);dialog.current.close();}}>
      {field('clue','Clues',Object.entries(clueNames))}
      {field('region','Region',['World',...Object.keys(regions)].map(region=>[region,region+' ('+(region==='World'?countries.length:regions[region].split(' ').length)+')']))}
      {field('practice','Practice mode',Object.entries(practiceNames))}
      {field('difficulty','Multiple-choice alternatives',[['random','Random'],['similar','More challenging (similar or nearby)']])}
      {field('length','Session length',[['all','Default / all'],['10','10 countries'],['20','20 countries'],['50','50 countries']])}
      {field('spelling','Spelling',[['exact','Exact spelling'],['flexible','Ignore case and accents']])}
      <p className="settings-note">Changing settings starts a new session.</p>
      <button type="submit" className="submit">Apply settings</button>
    </form>
  </Modal>;
}
export function Statistics({dialog,stats,settings,mode,onImport}){
  const [skill,setSkill]=useState(skillKey(settings,mode));
  const [filter,setFilter]=useState('');
  const [backupMessage,setBackupMessage]=useState('');
  const [pendingBackup,setPendingBackup]=useState(null);
  const pool=eligible(countries,settings), values=summary(stats,skill,pool);
  const rows=pool.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase()) && stats.skills[skill]?.[c.id])
    .sort((a,b)=>retentionLevel(stats.skills[skill][a.id])-retentionLevel(stats.skills[skill][b.id])||a.name.localeCompare(b.name));
  useEffect(()=>setSkill(skillKey(settings,mode)),[settings,mode]);
  return <Modal dialog={dialog} title="Statistics">
    <p>Progress for {settings.region==='World'?'all countries':settings.region}. Each clue and answer method has its own learning history.</p>
    <label className="setting-field"><span id="statistics-skill-label">Skill</span>
      <select aria-labelledby="statistics-skill-label" value={skill} onChange={event=>setSkill(event.target.value)}>
        {Object.entries(clueNames).flatMap(([id,label])=>(id==='reverse'?['choice']:['type','choice']).map(method=><option key={id+'-'+method} value={id+'-'+method}>{label} · {method==='type'?'Typed':'Multiple choice'}</option>))}
      </select>
    </label>
    <div className="stats-grid">
      {[['Encountered',values.seen+'/'+pool.length],['Mastered',values.mastered+'/'+pool.length],['Unassisted accuracy',values.rounds?Math.round(values.first/values.rounds*100)+'%':'—'],['Due for review',values.due],['Needs review',values.review],['Rounds completed',values.rounds],['Best streak (all skills)',stats.bestStreak||0]].map(([label,value])=><div className="stat-tile" key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </div>
    <p>Mastery requires four successful unassisted reviews spaced over at least 11 days. Early repeat answers improve familiarity, not retention. Existing practice counts are preserved; older mastery needs confirmation through spaced reviews.</p>
    <h3>Progress backup</h3>
    <div className="backup-actions">
      <button className="hint-button" onClick={()=>{
        const url=URL.createObjectURL(new Blob([JSON.stringify(progressBackup(stats),null,2)],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download='flags-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }}>Export progress</button>
      <label className="backup-import">Import progress<input type="file" accept=".json,application/json" aria-label="Import progress file" onChange={async event=>{
        const file=event.target.files?.[0];event.target.value='';setPendingBackup(null);
        if(!file)return;
        try{
          if(file.size>2000000)throw Error('Progress file is too large.');
          setPendingBackup(parseProgressBackup(JSON.parse(await file.text()),countries));setBackupMessage('Valid backup. Replace current learning history?');
        }catch(error){setBackupMessage(error.message||'Unable to read progress file.');}
      }}/></label>
    </div>
    {backupMessage&&<p role="status">{backupMessage}</p>}
    {pendingBackup&&<div className="backup-actions"><button className="hint-button" onClick={()=>{onImport(pendingBackup);setPendingBackup(null);setBackupMessage('Progress imported.')}}>Replace progress</button><button className="hint-button" onClick={()=>{setPendingBackup(null);setBackupMessage('Import cancelled.')}}>Cancel</button></div>}
    <h3>Country progress</h3>
    <input className="stats-search" aria-label="Filter country progress" placeholder="Filter countries…" value={filter} onChange={event=>setFilter(event.target.value)}/>
    {rows.length?<ul className="stats-list">{rows.map(c=>{const entry=stats.skills[skill][c.id];return <li key={c.id}><span>{c.name}<small>{regionOf(c.id)} · {entry.rounds} rounds</small></span><span>{retentionLevel(entry)>=4?'Mastered':entry.lastOutcome==='review'?'Review':'Learning'}<small>Retention {retentionLevel(entry)}/5 · Familiarity {entry.level}/5</small></span></li>})}</ul>:<p>No matching completed rounds yet.</p>}
  </Modal>;
}

export function Explorer({dialog,stats,settings,mode,open,onClose}){
  const [query,setQuery]=useState('');
  const [region,setRegion]=useState('World');
  const [selected,setSelected]=useState(null);
  const list=countries.filter(c=>(region==='World'||regionOf(c.id)===region)&&c.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <Modal dialog={dialog} title="Country explorer" className="explorer-dialog" onClose={onClose}>
    {open&&<>{selected?<div className="explorer-detail">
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
    </>}</>}
  </Modal>;
}

