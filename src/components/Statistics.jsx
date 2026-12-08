import React,{useEffect,useState} from 'react';
import countries from '../countries.json';
import {quizClues,normaliseSearch,forcedChoice,regionOf,eligible,skillKey,summary,progressBackup,parseProgressBackup,retentionLevel,isDue} from '../learning';
import {Screen} from './Screen';
import {MasteryMap,History,ConfusionReview} from './LearningInsights';

const sections=[['overview','Overview'],['countries','Countries'],['review','Review'],['data','Data']];
const countryStatus=entry=>!entry?'unseen':entry.lastOutcome==='review'?'review':retentionLevel(entry)>=4?'mastered':'learning';
const statusLabels={unseen:'Not practised',review:'Needs review',mastered:'Mastered',learning:'Learning'};

export default function Statistics({stats,settings,mode,activeSkill,onImport,onReset,onPair,onClose,navigate,onDaily,dailyCount}){
  const [skill,setSkill]=useState(activeSkill??skillKey(settings,mode));
  const [section,setSection]=useState('overview');
  const [filter,setFilter]=useState('');
  const [statusFilter,setStatusFilter]=useState('seen');
  const [showMap,setShowMap]=useState(false);
  const [showHistory,setShowHistory]=useState(false);
  const [backupMessage,setBackupMessage]=useState('');
  const [pendingBackup,setPendingBackup]=useState(null);
  const [confirmReset,setConfirmReset]=useState(false);
  const pool=eligible(countries,settings),values=summary(stats,skill,pool);
  const entries=stats.skills[skill]??{};
  const rows=pool.filter(c=>{
    const entry=entries[c.id],status=countryStatus(entry);
    return normaliseSearch(c.name).includes(normaliseSearch(filter.trim()))&&
      (statusFilter==='all'||(statusFilter==='seen'?!!entry:statusFilter==='due'?isDue(entry):status===statusFilter));
  }).sort((a,b)=>Number(isDue(entries[b.id]))-Number(isDue(entries[a.id]))||retentionLevel(entries[a.id])-retentionLevel(entries[b.id])||a.name.localeCompare(b.name));
  const reviewRows=pool.filter(c=>isDue(entries[c.id])||entries[c.id]?.lastOutcome==='review').sort((a,b)=>Number(isDue(entries[b.id]))-Number(isDue(entries[a.id]))||retentionLevel(entries[a.id])-retentionLevel(entries[b.id])||a.name.localeCompare(b.name));
  const confusionEntries=Object.fromEntries(pool.filter(c=>Object.keys(entries[c.id]?.confusions??{}).length).map(c=>[c.id,entries[c.id]]));
  const confusionCount=Object.keys(confusionEntries).length;
  const savedDaily=dailyCount(skill);
  const startDaily=()=>onDaily(skill);
  const dailyLabel=savedDaily!==null?'Continue daily practice · '+savedDaily+'/10':'Start daily practice';
  const dates=Object.keys(stats.history?.[skill]??{}).length;
  useEffect(()=>setSkill(activeSkill??skillKey(settings,mode)),[activeSkill,settings,mode]);
  function changeSection(next){
    setSection(next);setConfirmReset(false);
    if(next!=='data'){setPendingBackup(null);setBackupMessage('');}
  }
  function showCountries(status='seen'){setStatusFilter(status);setFilter('');changeSection('countries');}
  const renderCountry=c=>{
    const entry=entries[c.id],status=countryStatus(entry);
    return <li key={c.id} className="progress-country-row">
      <button className="progress-country-link" onClick={()=>navigate('explore/'+c.id)}><img loading="lazy" src={'/flags/'+c.id+'.svg'} alt=""/><span><strong>{c.name}</strong><small>{regionOf(c.id)} · {entry?.rounds??0} rounds</small></span></button>
      <span className="progress-country-result"><span className={'progress-status status-'+status}>{statusLabels[status]}{isDue(entry)?' · Due':''}</span><small>Retention {retentionLevel(entry)}/5 · Familiarity {entry?.level??0}/5</small></span>
    </li>;
  };
  return <Screen title="Statistics" onClose={onClose} navigate={navigate} screen="progress">
    <div className="progress-filter-bar">
      <label className="setting-field"><span id="statistics-skill-label">Skill</span>
        <select aria-labelledby="statistics-skill-label" value={skill} onChange={event=>{setSkill(event.target.value);setShowHistory(false);}}>
          {quizClues().flatMap(([id,label])=>(forcedChoice(id)?['choice']:['type','choice']).map(method=><option key={id+'-'+method} value={id+'-'+method}>{label} · {['locate','worldlocate'].includes(id)?'Map selection':method==='type'?'Typed':'Multiple choice'}</option>))}
        </select>
      </label>
      <div className="progress-scope"><span>Region</span><strong>{settings.region==='World'?'All countries':settings.region}</strong><small>{pool.length} countries</small></div>
    </div>
    <nav className="progress-sections" aria-label="Progress sections">
      {sections.map(([id,label])=><button key={id} type="button" aria-pressed={section===id} onClick={()=>changeSection(id)}>{label}</button>)}
    </nav>
    <div className="progress-panel" aria-label={sections.find(([id])=>id===section)?.[1]}>
      {section==='overview'&&<>
        <section className="progress-card progress-daily"><div><h2>Daily practice</h2><p>{values.due} due · {pool.length-values.seen} new countries</p><small>10 questions, prioritised for you.</small></div><button className="submit" onClick={startDaily}>{dailyLabel}</button></section>
        <section className="progress-card progress-metrics" aria-label="Learning summary">
          <h2>Learning summary</h2>
          <div className="stats-grid progress-primary">
            {[['Encountered',values.seen],['Mastered',values.mastered]].map(([label,count])=><div className="progress-metric" key={label}><span>{label}</span><strong>{count}/{pool.length}</strong><div className="progress-meter" aria-hidden="true"><i style={{width:100*count/pool.length+'%'}}/></div></div>)}
            <div className="progress-metric"><span>Unassisted accuracy</span><strong>{values.rounds?Math.round(values.first/values.rounds*100)+'%':'—'}</strong><small>{values.first} of {values.rounds} rounds</small></div>
          </div>
          <dl className="progress-secondary">{[['Due for review',values.due],['Needs review',values.review],['Rounds completed',values.rounds],['Best streak (all skills)',stats.bestStreak||0]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <div className="progress-inline-actions"><button className="hint-button" onClick={()=>showCountries()}>Country progress</button><button className="hint-button" onClick={()=>changeSection('review')}>Review countries{reviewRows.length?' · '+reviewRows.length:''}</button></div>
          <details className="progress-explanation"><summary>How mastery is measured</summary><p>Mastery requires four successful unassisted reviews spaced over at least 11 days. Early repeat answers improve familiarity, not retention. Existing practice counts are preserved; older mastery needs confirmation through spaced reviews.</p></details>
        </section>
        <section className="progress-card"><h2>Practice history</h2><History days={stats.history?.[skill]} limit={showHistory?14:3}/>{dates>3&&<button className="hint-button" aria-expanded={showHistory} onClick={()=>setShowHistory(v=>!v)}>{showHistory?'Show less history':'Show more history'}</button>}</section>
      </>}
      {section==='countries'&&<>
        <section className="progress-card"><div className="progress-section-heading"><h2>Mastery map</h2><button className="hint-button" aria-expanded={showMap} onClick={()=>setShowMap(v=>!v)}>{showMap?'Hide mastery map':'Show mastery map'}</button></div>{showMap?<MasteryMap pool={pool} entries={entries} navigate={navigate}/>:<p>Explore learning status geographically.</p>}</section>
        <section className="progress-card"><div className="progress-section-heading"><h2>Country progress</h2><small>{rows.length} of {pool.length}</small></div>
          <div className="progress-country-filters"><label className="setting-field"><span>Search</span><input className="stats-search" aria-label="Filter country progress" placeholder="Filter countries…" value={filter} onChange={e=>setFilter(e.target.value)}/></label><label className="setting-field"><span id="progress-status-label">Status</span><select aria-labelledby="progress-status-label" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}>{[['seen','Practised'],['all','All countries'],['due','Due for review'],['review','Needs review'],['learning','Learning'],['mastered','Mastered'],['unseen','Not practised']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></div>
          {rows.length?<ul className="stats-list progress-country-list">{rows.map(renderCountry)}</ul>:<p>No countries match these filters.</p>}
        </section>
      </>}
      {section==='review'&&<>
        <section className="progress-card"><div className="progress-section-heading"><h2>Review queue</h2><small>{reviewRows.length} countries</small></div><p>{values.due} due now · {values.review} needing further practice. A country can count in both groups.</p><button className="hint-button" onClick={startDaily}>{dailyLabel}</button>{reviewRows.length?<ul className="stats-list progress-country-list">{reviewRows.map(renderCountry)}</ul>:<p>Nothing to review for this skill yet.</p>}</section>
        <section className="progress-card progress-confusions">{confusionCount?<ConfusionReview onPair={(a,b,clue)=>onPair(a,b,clue,skill.split('-')[1])} clue={skill.split('-')[0]} entries={confusionEntries}/>:<><h2>Frequently confused countries</h2><p>No recorded confusions for this skill yet.</p></>}</section>
      </>}
      {section==='data'&&<section className="progress-card progress-data">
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
    {pendingBackup&&<div className="backup-actions"><button className="hint-button" onClick={()=>{if(onImport(pendingBackup)){setPendingBackup(null);setBackupMessage('Progress imported.');}else setBackupMessage('Could not save imported progress.')}}>Replace progress</button><button className="hint-button" onClick={()=>{setPendingBackup(null);setBackupMessage('Import cancelled.')}}>Cancel</button></div>}
    <section className="reset-progress"><h3>Reset all learning data</h3>
      <p>Clear all mastery, history, streaks, quiz sessions, daily practice and practice settings on this browser. Your theme and downloaded offline assets stay available.</p>
      {!confirmReset?<button className="hint-button" onClick={()=>setConfirmReset(true)}>Reset all data</button>:<div className="backup-actions"><p role="alert">This cannot be undone. Export a backup first if you want to keep your progress.</p><button className="hint-button" onClick={()=>{if(!onReset())setBackupMessage('Reset failed. Your progress has not been cleared.');}}>Confirm reset all data</button><button className="hint-button" onClick={()=>setConfirmReset(false)}>Cancel reset</button></div>}
    </section>

      </section>}
    </div>
  </Screen>;
}
