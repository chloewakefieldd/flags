import React,{useEffect,useMemo,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {SatelliteMap} from '../SatelliteMap';
import {quizClues,normaliseSearch,forcedChoice,regions,regionOf,clueNames,eligible,skillKey,summary,progressBackup,parseProgressBackup,retentionLevel} from '../learning';
import {Screen} from './Screen';
import {MasteryMap,History,ConfusionReview} from './LearningInsights';
export default function Statistics({stats,settings,mode,activeSkill,onImport,onReset,onPair,onClose,navigate,onDaily,dailyCount}){
  const [skill,setSkill]=useState(activeSkill??skillKey(settings,mode));
  const [filter,setFilter]=useState('');
  const [showMap,setShowMap]=useState(false);
  const [backupMessage,setBackupMessage]=useState('');
  const [pendingBackup,setPendingBackup]=useState(null);
  const [confirmReset,setConfirmReset]=useState(false);
  const pool=eligible(countries,settings), values=summary(stats,skill,pool);
  const rows=pool.filter(c=>normaliseSearch(c.name).includes(normaliseSearch(filter)) && stats.skills[skill]?.[c.id])
    .sort((a,b)=>retentionLevel(stats.skills[skill][a.id])-retentionLevel(stats.skills[skill][b.id])||a.name.localeCompare(b.name));
  useEffect(()=>setSkill(activeSkill??skillKey(settings,mode)),[activeSkill,settings,mode]);
  return <Screen title="Statistics" onClose={onClose} navigate={navigate} screen="progress">
    <p>Progress for {settings.region==='World'?'all countries':settings.region}. Each clue and answer method has its own learning history.</p>
    <label className="setting-field"><span id="statistics-skill-label">Skill</span>
      <select aria-labelledby="statistics-skill-label" value={skill} onChange={event=>setSkill(event.target.value)}>
        {quizClues().flatMap(([id,label])=>(forcedChoice(id)?['choice']:['type','choice']).map(method=><option key={id+'-'+method} value={id+'-'+method}>{label} · {['locate','worldlocate'].includes(id)?'Map selection':method==='type'?'Typed':'Multiple choice'}</option>))}
      </select>
    </label>
    <section className="daily-practice"><h3>Daily practice</h3><p>{values.due} due · {pool.length-values.seen} new in this region and skill. Practise ten countries, prioritising due reviews, then unseen countries.</p><button className="submit" onClick={()=>onDaily(skill)}>{dailyCount(skill)!==null?'Continue daily practice · '+dailyCount(skill)+'/10':'Start daily practice'}</button></section>
    <div className="stats-grid">
      {[['Encountered',values.seen+'/'+pool.length],['Mastered',values.mastered+'/'+pool.length],['Unassisted accuracy',values.rounds?Math.round(values.first/values.rounds*100)+'%':'—'],['Due for review',values.due],['Needs review',values.review],['Rounds completed',values.rounds],['Best streak (all skills)',stats.bestStreak||0]].map(([label,value])=><div className="stat-tile" key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </div>
    <p>Mastery requires four successful unassisted reviews spaced over at least 11 days. Early repeat answers improve familiarity, not retention. Existing practice counts are preserved; older mastery needs confirmation through spaced reviews.</p>
    <h3>Mastery map</h3>
    <button className="hint-button" aria-expanded={showMap} onClick={()=>setShowMap(v=>!v)}>{showMap?'Hide mastery map':'Show mastery map'}</button>
    {showMap&&<MasteryMap pool={pool} entries={stats.skills[skill]??{}} navigate={navigate}/>}
    <h3>Practice history</h3><History days={stats.history?.[skill]}/>
    <ConfusionReview onPair={(a,b,clue)=>onPair(a,b,clue,skill.split('-')[1])} clue={skill.split('-')[0]} entries={Object.fromEntries(pool.filter(c=>stats.skills[skill]?.[c.id]).map(c=>[c.id,stats.skills[skill][c.id]]))}/>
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
    <h3>Country progress</h3>
    <input className="stats-search" aria-label="Filter country progress" placeholder="Filter countries…" value={filter} onChange={event=>setFilter(event.target.value)}/>
    {rows.length?<ul className="stats-list">{rows.map(c=>{const entry=stats.skills[skill][c.id];return <li key={c.id}><span>{c.name}<small>{regionOf(c.id)} · {entry.rounds} rounds</small></span><span>{retentionLevel(entry)>=4?'Mastered':entry.lastOutcome==='review'?'Review':'Learning'}<small>Retention {retentionLevel(entry)}/5 · Familiarity {entry.level}/5</small></span></li>})}</ul>:<p>No matching completed rounds yet.</p>}
  </Screen>;
}

