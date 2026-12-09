import React,{useContext} from 'react';
import countries from '../countries.json';
import {quizClues,normaliseSearch,forcedChoice,regionOf,regions,eligible,skillKey,summary,retentionLevel,isDue} from '../learning';
import {Screen,useViewState,NavigationContext} from './Screen';
import {readGameResults,bestResult,missedCountries,aroundResultRegion,spotResult} from '../engine/game-results';
import {readGame,spotScore,spotAnswered,flagPairs,aroundTitle,aroundPool,worldRegions} from '../engine/games';
import {gameForRoute} from '../engine/routes';
import {MasteryMap,History,ConfusionReview} from './LearningInsights';

const sections=[['overview','Overview'],['countries','Countries'],['review','Review']];
const gameLabels={quiz:'Quiz',aroundtheworld:'Around the world',spot:'Similar flags'};
const countryStatus=entry=>!entry?'unseen':entry.lastOutcome==='review'?'review':retentionLevel(entry)>=4?'mastered':'learning';
const statusLabels={unseen:'Not practised',review:'Needs review',mastered:'Mastered',learning:'Learning'};

export default function Statistics({stats,settings,mode,activeSkill,onPair,navigate,onDaily,dailyCount,epoch}){
  const {activeGame}=useContext(NavigationContext);
  const [game,setGame]=useViewState('statistics','game',gameForRoute(activeGame));
  const [region,setRegion]=useViewState('statistics','region','World');
  const [skill,setSkill]=useViewState('statistics','skill',activeSkill??skillKey(settings,mode));
  const [section,setSection]=useViewState('statistics','section','overview');
  const [filter,setFilter]=useViewState('statistics','filter','');
  const [statusFilter,setStatusFilter]=useViewState('statistics','statusFilter','seen');
  const [showMap,setShowMap]=useViewState('statistics','showMap',false);
  const [showHistory,setShowHistory]=useViewState('statistics','showHistory',false);
  const pool=eligible(countries,{region}),values=summary(stats,skill,pool);
  const records=readGameResults(epoch,countries);
  const entries=stats.skills[skill]??{};
  const rows=pool.filter(c=>{
    const entry=entries[c.id],status=countryStatus(entry);
    return normaliseSearch(c.name).includes(normaliseSearch(filter.trim()))&&
      (statusFilter==='all'||(statusFilter==='seen'?!!entry:statusFilter==='due'?isDue(entry):status===statusFilter));
  }).sort((a,b)=>Number(isDue(entries[b.id]))-Number(isDue(entries[a.id]))||retentionLevel(entries[a.id])-retentionLevel(entries[b.id])||a.name.localeCompare(b.name));
  const reviewRows=pool.filter(c=>isDue(entries[c.id])||entries[c.id]?.lastOutcome==='review').sort((a,b)=>Number(isDue(entries[b.id]))-Number(isDue(entries[a.id]))||retentionLevel(entries[a.id])-retentionLevel(entries[b.id])||a.name.localeCompare(b.name));
  const confusionEntries=Object.fromEntries(pool.filter(c=>Object.keys(entries[c.id]?.confusions??{}).length).map(c=>[c.id,entries[c.id]]));
  const confusionCount=Object.keys(confusionEntries).length;
  const savedDaily=dailyCount(skill,region);
  const startDaily=()=>onDaily(skill,region);
  const dailyLabel=savedDaily!==null?'Continue daily practice · '+savedDaily+'/10':'Start daily practice';
  const dates=Object.keys(stats.history?.[skill]??{}).length;
  function changeSection(next){setSection(next);}
  function showCountries(status='seen'){setStatusFilter(status);setFilter('');changeSection('countries');}
  const renderCountry=c=>{
    const entry=entries[c.id],status=countryStatus(entry);
    return <li key={c.id} className="progress-country-row">
      <button className="progress-country-link" onClick={()=>navigate('explore/'+c.id)}><img loading="lazy" src={'/flags/'+c.id+'.svg'} alt=""/><span><strong>{c.name}</strong><small>{regionOf(c.id)} · {entry?.rounds??0} rounds</small></span></button>
      <span className="progress-country-result"><span className={'progress-status status-'+status}>{statusLabels[status]}{isDue(entry)?' · Due':''}</span><small>Retention {retentionLevel(entry)}/5 · Familiarity {entry?.level??0}/5</small></span>
    </li>;
  };
  return <Screen title="Statistics" screen="progress">
    <nav className="progress-sections statistics-games" aria-label="Game statistics">{Object.entries(gameLabels).map(([id,label])=><button type="button" key={id} aria-pressed={game===id} onClick={()=>setGame(id)}>{label}</button>)}</nav>
    {game==='quiz'?<>
    <div className="progress-filter-bar">
      <label className="setting-field"><span id="statistics-skill-label">Skill</span>
        <select aria-labelledby="statistics-skill-label" value={skill} onChange={event=>{setSkill(event.target.value);setShowHistory(false);}}>
          {quizClues().flatMap(([id,label])=>(forcedChoice(id)?['choice']:['type','choice']).map(method=><option key={id+'-'+method} value={id+'-'+method}>{label} · {id==='locate'?'Map selection':method==='type'?'Typed':'Multiple choice'}</option>))}
        </select>
      </label>
      <label className="setting-field"><span>Region</span><select aria-label="Statistics region" value={region} onChange={e=>setRegion(e.target.value)}>{['World',...Object.keys(regions)].map(r=><option key={r} value={r}>{r==='World'?'All countries':r}</option>)}</select></label>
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
        <GameRecords game="quiz" records={records}/>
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
    </div>
    </>:<GameRecords game={game} records={records} active={readGame(game,epoch,countries)}/>}
  </Screen>;
}
function GameRecords({game,records,active}){
 const [worldRegion,setWorldRegion]=useViewState('statistics','worldRegion',active?.region??'World');
 const games=records.filter(r=>r.game===game&&(game!=='aroundtheworld'||aroundResultRegion(r)===worldRegion));
 const partial=game==='spot'?spotResult(active):null;
 const totals=partial&&!games.some(r=>r.id===partial.id)?[partial,...games]:games;
 const best=bestResult(games,game),missed=missedCountries(totals).slice(0,10);
 const coverage=new Map();
 if(game==='spot')for(const record of totals)for(const [key,targets] of Object.entries(record.pairProgress??{})){
  const seen=coverage.get(key)??new Set();targets.forEach(id=>seen.add(id));coverage.set(key,seen);
 }
 const mastered=flagPairs.filter(([a,b])=>coverage.get([a,b].sort().join(':'))?.size===2).length;
 const number=game==='aroundtheworld'?totals.reduce((n,r)=>n+r.mistakes,0):totals.reduce((n,r)=>n+r.correct,0);
 const total=totals.reduce((n,r)=>n+r.total,0);
 return <section className="progress-card game-records">
   <h2>{game==='quiz'?'Completed quizzes':game==='spot'?'Similar flags history':'Game history'}</h2>
   {game==='aroundtheworld'&&<label className="setting-field"><span>Region</span><select aria-label="Around the world statistics region" value={worldRegion} onChange={e=>setWorldRegion(e.target.value)}>{worldRegions.map(r=><option key={r} value={r}>{aroundTitle(r)}</option>)}</select></label>}
   <div className="game-record-metrics">
     <div className="progress-metric"><span>{game==='spot'?'Pairs answered':'Completed games'}</span><strong>{game==='spot'?total:games.length}</strong></div>
     <div className="progress-metric"><span>{game==='aroundtheworld'?'Fewest mistakes':'Highest recorded accuracy'}</span><strong>{best?(game==='aroundtheworld'?best.mistakes:Math.round(best.correct/best.total*100)+'%'):'—'}</strong></div>
     <div className="progress-metric"><span>{game==='aroundtheworld'?'Total mistakes':'Overall unassisted accuracy'}</span><strong>{game==='aroundtheworld'?number:total?Math.round(number/total*100)+'%':'—'}</strong></div>
   </div>
   {game==='spot'&&<div className="progress-metric"><span>Pairs mastered (both flags answered correctly)</span><strong>{mastered} / {flagPairs.length}</strong><small>{coverage.size} pairs attempted since coverage tracking began</small></div>}
   {active&&(game!=='aroundtheworld'||(active.region??'World')===worldRegion)&&<p>Latest game: {game==='spot'?spotScore(active)+' correct of '+spotAnswered(active)+' answered':active.claimed.length+' of '+aroundPool(countries,active.region).length+' countries identified · '+active.misses+' mistakes'}</p>}
   {!games.length?<p>{game==='spot'?'Recorded comparison batches will appear here.':'Completed games will appear here. Earlier games without recorded results are not included.'}</p>:<>
     <h3>Recent results</h3><ul className="stats-list">{games.slice(0,5).map(r=><li key={r.id}><span>{new Date(r.at).toLocaleDateString('en-GB')}<small>{r.group}</small></span><strong>{game==='aroundtheworld'?r.mistakes+' mistakes':r.correct+' / '+r.total}</strong></li>)}</ul>
     {missed.length>0&&<><h3>Countries to review</h3><ul className="stats-list">{missed.map(([id,n])=><li key={id}><span>{countries.find(c=>c.id===id)?.name}</span><strong>{n}</strong></li>)}</ul></>}
   </>}
 </section>;
}
