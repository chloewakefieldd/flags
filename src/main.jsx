import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import countries from './countries.json';
import {matchesName, letterHint} from './game';
import {Icon} from './Icons';
import {SatelliteMap, preloadCountryOutline} from './SatelliteMap';
import {regions,regionOf,clueNames,practiceNames,storageKeys,loadSettings,loadStats,saveStored,loadSession,eligible,skillKey,recordResult,summary,nextPracticeRound,flexibleMatch,finiteSession,sessionLimit,progressBackup,parseProgressBackup} from './learning';
import './styles.css';

function Help({dialog}) {
  return <dialog ref={dialog} aria-labelledby="help-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <div className="help-body">
      <div className="help-title"><h2 id="help-title">How to play</h2><button className="icon-button" aria-label="Close help" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      <p>Identify the country from the national flag, the amber highlight on the satellite map, or both depending on your practice settings. Use the map controls, pinch on a touchscreen, or hold Ctrl or Command while scrolling over the map to take a closer look.</p>
      <h3>Type answer</h3><p>Enter the English country name and press Enter. By default, capitals, spaces, accents, hyphens and apostrophes all count. You can optionally relax case and accents in Practice settings.</p>
      <h3>Multiple choice</h3><p>Pick one of four names, or press A, B, C or D on a keyboard. You can switch modes at any time during a round.</p>
      <p>In Type answer mode, use <strong>Reveal letter</strong> for a spelling hint. Each press uncovers the next letter.</p>
      <p>Country outline uses a simplified silhouette; Select the flag displays a country name with four flag alternatives. Confused countries prioritises countries you have mistaken for one another. Set a session length to practise a fixed number of distinct countries.</p>
      <p>A correct answer moves you to a new country. After a miss, keep trying, skip, or reveal the answer. Practice settings also offers regional, adaptive and all-countries-once sessions.</p>
      <h3>Practice modes</h3><p>Adaptive practice prioritises difficult and due countries. Review mistakes revisits missed or assisted answers, or uses random practice if there are none. All countries once visits every country in the selected region. Exam mode allows one attempt per country, hides hints and reveals results only at the end. Settings and progress are saved on this device.</p>
      <details><summary>Accepted country names (195)</summary>
        <p>The set covers the 193 UN members, Palestine and Vatican City. These are the exact spellings used in both modes.</p>
        <ul className="country-list">{countries.map(c=><li key={c.id}>{c.name}</li>)}</ul>
      </details>
      <p className="credits">Satellite imagery from NASA Blue Marble. Country boundaries from Natural Earth. Flag artwork from Flagcdn. Country data from <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">Countries</a> (ODbL).</p>
    </div>
  </dialog>;
}

function LetterHint({name, solved, onReveal, count}) {
  const {prefix, maskedRest, total} = letterHint(name, count);
  return <div className="letter-hint">
    <button type="button" className="hint-button" aria-controls="hint-spelling"
      disabled={solved || count >= total}
      onClick={onReveal}>
      <Icon name="bulb" size={18}/>Reveal letter
    </button>
    <span id="hint-spelling" aria-live="polite" aria-atomic="true">
      {count > 0 && <>
        <span aria-hidden="true" className="hint-spelling">{prefix}<span>{maskedRest}</span></span>
        <span className="sr-only">{count} of {total} letters revealed. {prefix.trimEnd()}</span>
      </>}
    </span>
  </div>;
}

// Measure the actual slot, not container query height units (which can be
// reported inconsistently by WebKit for a stretching grid item).
function Flag({country}) {
  const slot = useRef(null);
  const image = useRef(null);
  function fit() {
    const box = slot.current;
    const img = image.current;
    if(!box || !img || !img.naturalWidth || !img.naturalHeight) return;
    const {width,height} = box.getBoundingClientRect();
    const scale = Math.min(width/img.naturalWidth,height/img.naturalHeight);
    if(!(scale>0)) return;
    img.style.width = img.naturalWidth*scale+'px';
    img.style.height = img.naturalHeight*scale+'px';
    img.dataset.fitted = 'true';
  }
  useLayoutEffect(()=>{
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(slot.current);
    return ()=>observer.disconnect();
  },[country.id]);
  return <div className="flag-picture" ref={slot}>
    <img ref={image} className={'flag'+(country.id==='np'?' flag-shaped':'')} src={'/flags/'+country.id+'.svg'}
      onLoad={fit} alt="National flag of the country to identify" draggable="false"/>
  </div>;
}

// The shipped outlines are simplified geographic paths in equirectangular coordinates.
// Shift disconnected pieces near the country centre before fitting the silhouette.
function CountryOutline({country}){
  const [path,setPath]=useState('');
  const [view,setView]=useState(null);
  const [unavailable,setUnavailable]=useState(false);
  const shape=useRef(null);
  useEffect(()=>{
    let active=true;
    preloadCountryOutline(country.id).then(value=>{if(active){const outline=typeof value==='string'?value:'';setPath(outline);setUnavailable(!outline);}});
    return ()=>{active=false};
  },[country.id]);
  const pieces=path.match(/M[^M]+/g)??[];
  useLayoutEffect(()=>{
    if(!pieces.length||!shape.current)return;
    const b=shape.current.getBBox();
    if(b.width<=0||b.height<=0){setUnavailable(true);return;}
    const pad=Math.max(b.width,b.height)*.09;
    setView([b.x-pad,b.y-pad,b.width+pad*2,b.height+pad*2].join(' '));
  },[path]);
  return <div className="outline-picture">
    <svg role="img" aria-label="Unlabelled country outline" viewBox={view??'0 0 360 180'} preserveAspectRatio="xMidYMid meet" style={{visibility:view?'visible':'hidden'}}>
      <g ref={shape} fill="currentColor" fillRule="evenodd">{pieces.map((piece,index)=>{
        const x=Number(piece.match(/^M(-?[\d.]+)/)?.[1]);
        const shift=Number.isFinite(x)?360*Math.round((country.point[0]-x)/360):0;
        return <path key={index} d={piece} transform={'translate('+shift+' 0)'}/>;
      })}</g>
    </svg>
    {!view&&<span role="status">{unavailable?'Outline unavailable. You can skip this country.':'Loading outline…'}</span>}
  </div>;
}

function PracticeTools({theme, themeLabel, onHelp, onToggleTheme, onSettings, onStats, onExplorer, count, locked, exam}) {
  return <div className="practice-tools">
    <span className="country-count"><Icon name="globe" size={18}/>{count} countries</span>
    <div className="utility-actions">
      <button type="button" onClick={onHelp} disabled={exam} aria-label="How to play" title="How to play">
        <Icon name="help" size={18}/><span>How to play</span>
      </button>
      <button type="button" aria-label="Practice settings" title="Practice settings" disabled={locked} onClick={onSettings}><Icon name="settings" size={18}/></button>
      <button type="button" aria-label="Statistics" title="Statistics" disabled={exam} onClick={onStats}><Icon name="stats" size={18}/></button>
      <button type="button" aria-label="Country explorer" title="Country explorer" disabled={exam} onClick={onExplorer}><Icon name="book" size={18}/></button>
      <button type="button" title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
        <Icon name={theme==='dark'?'sun':'moon'} size={18}/>
      </button>
    </div>
  </div>;
}

function Modal({dialog,title,children,onClose,className}){
  return <dialog ref={dialog} className={className} aria-label={title} onClose={onClose} onClick={event=>{if(event.target===dialog.current)dialog.current.close();}}>
    <div className="help-body">
      <div className="help-title"><h2>{title}</h2><button className="icon-button" aria-label={'Close '+title.toLowerCase()} onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      {children}
    </div>
  </dialog>;
}
function Settings({dialog,settings,onApply}){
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
function Statistics({dialog,stats,settings,mode,onImport}){
  const [skill,setSkill]=useState(skillKey(settings,mode));
  const [filter,setFilter]=useState('');
  const [backupMessage,setBackupMessage]=useState('');
  const [pendingBackup,setPendingBackup]=useState(null);
  const pool=eligible(countries,settings), values=summary(stats,skill,pool);
  const rows=pool.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase()) && stats.skills[skill]?.[c.id])
    .sort((a,b)=>stats.skills[skill][a.id].level-stats.skills[skill][b.id].level||a.name.localeCompare(b.name));
  useEffect(()=>setSkill(skillKey(settings,mode)),[settings,mode]);
  return <Modal dialog={dialog} title="Statistics">
    <p>Progress for {settings.region==='World'?'all countries':settings.region}. Each clue and answer method has its own learning history.</p>
    <label className="setting-field"><span id="statistics-skill-label">Skill</span>
      <select aria-labelledby="statistics-skill-label" value={skill} onChange={event=>setSkill(event.target.value)}>
        {Object.entries(clueNames).flatMap(([id,label])=>(id==='reverse'?['choice']:['type','choice']).map(method=><option key={id+'-'+method} value={id+'-'+method}>{label} · {method==='type'?'Typed':'Multiple choice'}</option>))}
      </select>
    </label>
    <div className="stats-grid">
      {[['Encountered',values.seen+'/'+pool.length],['Mastered',values.mastered+'/'+pool.length],['Unassisted accuracy',values.rounds?Math.round(values.first/values.rounds*100)+'%':'—'],['Needs review',values.review],['Rounds completed',values.rounds],['Best streak (all skills)',stats.bestStreak||0]].map(([label,value])=><div className="stat-tile" key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </div>
    <p>Mastery requires at least four net successful, unassisted reviews. Incorrect answers, hints, switching answer methods, skips and reveals do not count as unassisted success.</p>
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
    {rows.length?<ul className="stats-list">{rows.map(c=>{const entry=stats.skills[skill][c.id];return <li key={c.id}><span>{c.name}<small>{regionOf(c.id)} · {entry.rounds} rounds</small></span><span>{entry.level>=4?'Mastered':entry.lastOutcome==='review'?'Review':'Learning'}<small>{entry.level}/5</small></span></li>})}</ul>:<p>No matching completed rounds yet.</p>}
  </Modal>;
}

function Explorer({dialog,stats,settings,mode,open,onClose}){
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
      <p>Current skill mastery: {stats.skills[skillKey(settings,mode)]?.[selected.id]?.level??0}/5</p>
    </div>:<>
      <label className="setting-field">Search countries<input aria-label="Search countries" placeholder="Search countries…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
      <label className="setting-field">Region<select aria-label="Explorer region" value={region} onChange={e=>setRegion(e.target.value)}>{['World',...Object.keys(regions)].map(r=><option key={r}>{r}</option>)}</select></label>
      <p>{list.length} countries</p>
      <ul className="explorer-list">{list.map(c=><li key={c.id}><button onClick={()=>setSelected(c)}><img loading="lazy" src={'/flags/'+c.id+'.svg'} alt=""/><span>{c.name}<small>{regionOf(c.id)}</small></span><Icon name="next" size={16}/></button></li>)}</ul>
    </>}</>}
  </Modal>;
}

// Follow the keyboard with a compositor-friendly transform rather than scrollBy.
function useMobileKeyboard(input, mode, completed) {
  useEffect(()=>{
    if(mode !== 'type' || !input.current) return;
    const field = input.current;
    const row = field.closest('.entry-row');
    const practice = field.closest('.practice');
    if(!row || !practice) return;
    const viewport = window.visualViewport;
    const mobile = window.matchMedia('(pointer: coarse)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const visibleHeight = ()=>viewport?.height ?? window.innerHeight;
    let restingHeight = visibleHeight();
    let layoutWidth = document.documentElement.clientWidth;
    let keyboardWasOpen = false;
    let originalScroll = window.scrollY;
    let manuallyScrolled = false;
    let applied = 0;
    let frame = 0;
    let lastTime = 0;
    let focusTimer = 0;

    function targetOffset() {
      const height = visibleHeight();
      if(!mobile.matches || (viewport && Math.abs(viewport.scale - 1) > .05)) return 0;
      const root = document.documentElement;
      if(root.clientWidth!==layoutWidth) {
        layoutWidth=root.clientWidth;
        restingHeight=Math.max(height,root.clientHeight);
        keyboardWasOpen=false;
        originalScroll=window.scrollY;
      }
      const focused=document.activeElement===field;
      if(!keyboardWasOpen && !focused) restingHeight=height;
      else restingHeight=Math.max(restingHeight,height);
      // Ignore small viewport changes caused by browser toolbars.
      const keyboard = Math.max(restingHeight, root.clientHeight) - height > 100;
      if(!keyboard || (!focused && !keyboardWasOpen)) {
        if(keyboardWasOpen) {
          keyboardWasOpen=false;
          restingHeight=height;
          if(!manuallyScrolled && Math.abs(window.scrollY-originalScroll)>1) {
            window.scrollTo({top:originalScroll,behavior:'instant'});
          }
        }
        return 0;
      }
      keyboardWasOpen=true;
      const bottom = (viewport?.offsetTop ?? 0) + height;
      // Undo our own transform in the measurement. Native Safari panning is
      // already reflected in the rect and visual viewport offset.
      const naturalBottom = row.getBoundingClientRect().bottom + applied;
      return Math.max(0, naturalBottom - bottom + 12);
    }

    function render(time) {
      frame = 0;
      const target = targetOffset();
      const dt = lastTime ? Math.min(50, Math.max(1, time - lastTime)) : 16.7;
      lastTime = time;
      // Short frame-rate-independent easing also handles discrete resize events.
      const next = reducedMotion.matches ? target : applied + (target - applied) * (1 - Math.exp(-dt / 45));
      applied = Math.abs(target - next) < .5 ? target : next;
      if(applied > 0) {
        practice.style.setProperty('--keyboard-transform', 'translate3d(0, ' + -applied + 'px, 0)');
      } else {
        practice.style.removeProperty('--keyboard-transform');
      }
      if(Math.abs(target - applied) > .1) {
        frame = requestAnimationFrame(render);
      } else {
        lastTime = 0;
      }
    }

    function update() {
      if(!frame) frame = requestAnimationFrame(render);
    }

    function onFocus() {
      if(!keyboardWasOpen) {
        originalScroll=window.scrollY;
        manuallyScrolled=false;
      }
      update();
      clearTimeout(focusTimer);
      focusTimer = window.setTimeout(update, 350);
    }
    function onBlur() {
      clearTimeout(focusTimer);
      update();
    }
    function onUserScroll(event) {
      if(keyboardWasOpen && !event.target.closest?.('.world')) manuallyScrolled=true;
    }
    window.addEventListener('touchmove',onUserScroll,{passive:true});
    field.addEventListener('focus', onFocus);
    field.addEventListener('blur', onBlur);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, {passive:true});
    if(document.activeElement === field) onFocus();
    return ()=>{
      window.removeEventListener('touchmove',onUserScroll);
      field.removeEventListener('focus', onFocus);
      field.removeEventListener('blur', onBlur);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
      clearTimeout(focusTimer);
      cancelAnimationFrame(frame);
      practice.style.removeProperty('--keyboard-transform');
    };
  },[input,mode,completed]);
}

function App() {
  const [theme,setTheme] = useState(()=>document.documentElement.dataset.theme);
  useEffect(()=>{
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme==='dark'?'#101112':'#f7f8f2';
    try { localStorage.setItem('flags-theme',theme); } catch {}
  },[theme]);
  const themeLabel = theme==='dark'?'Switch to light mode':'Switch to dark mode';

  const [settings,setSettings] = useState(loadSettings);
  const [stats,setStats] = useState(loadStats);
  const latestStats = useRef(stats);
  const [mode,setMode] = useState(()=>{
    try { return settings.clue==='reverse'||localStorage.getItem('flags-answer-mode')==='choice'?'choice':'type'; }
    catch { return 'type'; }
  });
  const [restored] = useState(()=>loadSession(countries,settings,mode));
  const [visited,setVisited] = useState(()=>restored?.visited??[]);
  const [completed,setCompleted] = useState(()=>!!restored?.completed);
  const [sessionResults,setSessionResults] = useState(()=>({correct:0,skip:0,reveal:0,wrong:0,...restored?.sessionResults}));
  const [examResults,setExamResults] = useState(()=>restored?.examResults??[]);
  const [roundNumber,setRoundNumber] = useState(()=>restored?.roundNumber??1);
  useEffect(()=>{
    try { localStorage.setItem('flags-answer-mode',mode); } catch {}
  },[mode]);
  const [round,setRound] = useState(()=>restored?.round??nextPracticeRound(countries,settings,stats,mode));
  const [roundKey,setRoundKey] = useState(0);
  const exam=settings.practice==='exam';
  const finite=finiteSession(settings);
  const reverse=settings.clue==='reverse';
  const pool = eligible(countries,settings);
  const nextRound = useRef(null);
  useEffect(()=>{
    if(completed)return;
    const next = nextPracticeRound(countries,settings,stats,mode,[...visited,round.target.id],round.target.id);
    nextRound.current = {after:round.target.id,round:next};
    if(!next)return;
    const flag = new Image();
    flag.src = '/flags/'+next.target.id+'.svg';
    nextRound.current.ready = Promise.allSettled([flag.decode(),preloadCountryOutline(next.target.id)]);
  },[round,roundKey,settings,mode,completed]);
  useEffect(()=>saveStored(storageKeys.settings,settings),[settings]);
  useEffect(()=>saveStored(storageKeys.stats,stats),[stats]);
  const [guess,setGuess] = useState(()=>restored?.guess??'');
  const [feedback,setFeedback] = useState(()=>restored?.outcome==='reveal'?'revealed':null);
  const [picked,setPicked] = useState(()=>restored?.outcome==='reveal'?round.target.name:'');
  const [hintCount,setHintCount]=useState(()=>restored?.attempts?.hints??0);
  const [attemptRevision,bumpAttempts]=useState(0);
  const timer = useRef();
  const locked = useRef(!!restored?.outcome && !restored?.completed);
  const input = useRef(null);
  useMobileKeyboard(input, mode, completed);
  const firstChoice = useRef(null);
  const help = useRef(null);
  const settingsDialog = useRef(null);
  const statsDialog = useRef(null);
  const explorerDialog=useRef(null);
  const [explorerOpen,setExplorerOpen]=useState(false);
  const attempts = useRef(restored?.attempts??{wrong:0,hints:0,switched:false});
  const generation = useRef(0);
  const pickedAnswer=useRef('');
  const outcomeRef = useRef(restored?.outcome??null);
  const modalOpen=()=>help.current?.open||settingsDialog.current?.open||statsDialog.current?.open||explorerDialog.current?.open;
  const shouldFocus = useRef(false);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  useEffect(()=>{
    if(shouldFocus.current && !modalOpen() && !completed) {
      (mode==='type'?input.current:firstChoice.current)?.focus({preventScroll:true});
    }
    shouldFocus.current=false;
  },[round,roundKey,mode,completed]);
  function setAnswerMode(next){
    if(mode===next || locked.current || exam || reverse) return;
    clearTimeout(timer.current);
    if(attempts.current.wrong || attempts.current.hints || guess)attempts.current.switched=true;
    setFeedback(null); setPicked(''); setMode(next);
  }
  function resetRound(next) {
    attempts.current={wrong:0,hints:0,switched:false};
    setHintCount(0);
    outcomeRef.current=null;
    setRound(next);
    setRoundKey(k=>k+1);
    setGuess('');setFeedback(null);setPicked('');
    locked.current=false;
  }
  function startSession(nextSettings=settings) {
    generation.current++;
    clearTimeout(timer.current);
    nextRound.current=null;
    setSettings(nextSettings);
    setVisited([]);setCompleted(false);setRoundNumber(1);
    setSessionResults({correct:0,skip:0,reveal:0,wrong:0});setExamResults([]);
    const nextMode=nextSettings.clue==='reverse'?'choice':mode;
    setMode(nextMode);
    resetRound(nextPracticeRound(countries,nextSettings,latestStats.current,nextMode));
  }
  function applySettings(next) {
    if(JSON.stringify(next)!==JSON.stringify(settings))startSession(next);
  }
  function record(outcome) {
    if(outcomeRef.current)return;
    outcomeRef.current=outcome;
    const result={...attempts.current,outcome};
    const updated=recordResult(latestStats.current,skillKey(settings,mode),round.target.id,result);
    latestStats.current=updated;
    setStats(updated);
    setSessionResults(previous=>({...previous,[outcome]:previous[outcome]+1}));
    if(exam)setExamResults(previous=>[...previous,{id:round.target.id,name:round.target.name,answer:outcome==='skip'?'Skipped':pickedAnswer.current,outcome}]);
  }
  async function advance() {
    const token=generation.current;
    const upcoming=nextRound.current?.after===round.target.id?nextRound.current:null;
    if(upcoming?.ready)await Promise.race([upcoming.ready,new Promise(resolve=>setTimeout(resolve,400))]);
    if(token!==generation.current)return;
    const done=[...visited,round.target.id];
    const needsFreshSelection=['adaptive','mistakes','confusions'].includes(settings.practice)||settings.difficulty==='similar';
    const next=upcoming&&!needsFreshSelection?upcoming.round:nextPracticeRound(countries,settings,latestStats.current,mode,done,round.target.id);
    if(finite)setVisited(done);
    if(!next){
      setCompleted(true);locked.current=false;setFeedback(null);setPicked('');
      return;
    }
    shouldFocus.current=true;
    resetRound(next);setRoundNumber(n=>n+1);
  }
  function skip(){
    if(locked.current||completed)return;
    locked.current=true;clearTimeout(timer.current);
    record('skip');advance();
  }
  function reveal(){
    if(locked.current||completed||exam)return;
    locked.current=true;clearTimeout(timer.current);
    record('reveal');setFeedback('revealed');setPicked(round.target.name);setGuess(round.target.name);
  }
  function submit(value) {
    if(locked.current||completed)return;
    clearTimeout(timer.current);
    if(value===''){
      setFeedback('empty'); input.current?.focus();
      timer.current=setTimeout(()=>setFeedback(null),1600);
      return;
    }
    const correct = mode==='type' && settings.spelling==='flexible'?flexibleMatch(value,round.target.name):matchesName(value,round.target.name);
    if(!correct){
      const mistaken=countries.find(c=>c.id!==round.target.id && flexibleMatch(value,c.name));
      if(mistaken)attempts.current.confusions=[...new Set([...(attempts.current.confusions??[]),mistaken.id])];
    }
    if(exam){
      pickedAnswer.current=value;
      locked.current=true;
      if(!correct)attempts.current.wrong++;
      record(correct?'correct':'wrong');
      advance();
      return;
    }
    setPicked(value);setFeedback(correct?'correct':'incorrect');
    if(correct) {
      locked.current=true;record('correct');
      timer.current=setTimeout(advance,1000);
    } else {
      attempts.current.wrong++;bumpAttempts(n=>n+1);
      if(mode==='type')input.current?.select();
      timer.current=setTimeout(()=>{setFeedback(null);setPicked('')},1500);
    }
  }
  useEffect(()=>{
    if(mode!=='choice'||completed) return;
    function onKey(event) {
      if(event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || modalOpen()) return;
      if(event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input,textarea,select'))) return;
      const index = ['a','b','c','d'].indexOf(event.key.toLowerCase());
      if(index<0 || locked.current) return;
      event.preventDefault();
      submit(round.choices[index].name);
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[mode,round,roundKey,settings,completed,visited,stats]);
  useEffect(()=>{
    saveStored(storageKeys.session,{settings,mode,target:round.target.id,choices:round.choices.map(c=>c.id),visited,completed,sessionResults,examResults,roundNumber,guess,attempts:attempts.current,outcome:outcomeRef.current});
  },[settings,mode,round,roundKey,visited,completed,sessionResults,examResults,roundNumber,guess,hintCount,attemptRevision,feedback]);
  useEffect(()=>{
    if(restored?.outcome && restored.outcome!=='reveal' && !restored.completed)advance();
  },[]);
  const msg = feedback==='correct'?'Correct!':feedback==='incorrect'?'Incorrect. Try again.':feedback==='empty'?'Enter a country name.':feedback==='revealed'?'The answer is '+round.target.name+'.':'';
  const blocked=feedback==='correct'||feedback==='revealed';
  return <>
    <main className="practice">
      <section className="intro" aria-labelledby="prompt">
        <div className="round-bar">
          <div className="round" aria-live="polite" aria-atomic="true"><span aria-hidden="true"/><span>Round {String(roundNumber).padStart(2,'0')}</span></div>
          <PracticeTools theme={theme} themeLabel={themeLabel} count={pool.length} locked={blocked} exam={exam&&!completed} onExplorer={()=>{setExplorerOpen(true);explorerDialog.current.showModal();}} onHelp={()=>help.current.showModal()} onSettings={()=>settingsDialog.current.showModal()} onStats={()=>statsDialog.current.showModal()} onToggleTheme={()=>setTheme(theme==='dark'?'light':'dark')}/>
        </div>
        <h1 id="prompt">{completed?'Practice complete':reverse?'Select the flag':'Name the country'}<span>.</span></h1>
        {(settings.region!=='World'||settings.clue!=='both'||settings.practice!=='random'||finite)&&<p className="practice-context">{settings.region} · {settings.clue==='both'?'Flag + map':clueNames[settings.clue]}{settings.practice==='random'?'':' · '+practiceNames[settings.practice]}{finite?' · '+visited.length+'/'+sessionLimit(settings,pool)+' completed':''}</p>}
      </section>
      {completed?<section className="answer-card completion-card"><h2>{exam?'Exam results':'Session finished'}</h2><p>{visited.length} of {sessionLimit(settings,pool)} countries attempted. {sessionResults.correct} answered correctly, {sessionResults.skip} skipped{exam?', '+sessionResults.wrong+' incorrect':', '+sessionResults.reveal+' revealed'}.</p>{exam&&<><strong className="exam-score">{Math.round(100*sessionResults.correct/sessionLimit(settings,pool))}%</strong><ul className="stats-list">{examResults.map(r=><li key={r.id}><span>{r.name}<small>{r.answer}</small></span><span>{r.outcome==='correct'?'Correct':r.outcome==='skip'?'Skipped':'Incorrect'}</span></li>)}</ul></>}<button className="submit" onClick={()=>startSession()}>Start again</button></section>:<>
      <div className={'clues clues-'+settings.clue} key={roundKey+'-'+round.target.id}>
        {['both','flag'].includes(settings.clue)&&<figure className="clue flag-clue">
          <Flag country={round.target}/>
        </figure>}
        {['both','map'].includes(settings.clue)&&<figure className="clue">
          <SatelliteMap country={round.target}/>
        </figure>}
        {settings.clue==='outline'&&<CountryOutline country={round.target}/>}
        {reverse&&<div className="reverse-prompt">{round.target.name}</div>}
      </div>
      <section className="answer-card" aria-label="Answer">
        <div className="answer-layout">
        <div className="answer-top">
          <div className="mode-switch" role="group" aria-label="Answer mode" hidden={reverse}>
            <button aria-pressed={mode==='type'} onClick={()=>setAnswerMode('type')} aria-disabled={blocked||exam}><Icon name="keyboard" size={18}/>Type answer</button>
            <button aria-pressed={mode==='choice'} onClick={()=>setAnswerMode('choice')} aria-disabled={blocked||exam}><Icon name="grid" size={18}/>Multiple choice</button>
          </div>
        </div>
        <div className="answer-body">{mode==='type'? <form onSubmit={e=>{e.preventDefault();if(!e.nativeEvent.isComposing)submit(guess)}}>
          <label className="sr-only" htmlFor="country-name">Enter the country name exactly</label>
          <div className="entry-row">
            <div className="answer-field">
            <input id="country-name" ref={input} type="text" value={guess} placeholder={feedback==='empty'?'Enter a country name…':'Enter the country name exactly…'} aria-invalid={feedback==='incorrect' || feedback==='empty'} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" enterKeyHint="go" readOnly={blocked}
              className={feedback || ''} onKeyDown={e=>{if(e.key==='Enter' && (e.nativeEvent.isComposing || e.nativeEvent.keyCode===229))e.preventDefault()}}
              onChange={e=>{setGuess(e.target.value);if(feedback && !locked.current){clearTimeout(timer.current);setFeedback(null)}}}/>
            {feedback && <span className={'field-feedback '+feedback} aria-hidden="true"><span className="feedback-word">{feedback==='correct'?'Correct':feedback==='incorrect'?'Try again':feedback==='revealed'?'Revealed':'Required'}</span><Icon name={feedback==='correct'||feedback==='revealed'?'check':feedback==='incorrect'?'close':'info'} size={19}/></span>}
            </div>
            <button className="submit" type="submit" aria-label="Check answer" aria-disabled={blocked}><span>Check<span className="submit-long"> answer</span></span><Icon name="enter" size={18}/></button>
          </div>
        </form>:<div className={'choices'+(reverse?' flag-choices':'')} role="group" aria-label={reverse?'Flag choices':'Country choices'}>
          {round.choices.map((c,index)=><button ref={index===0?firstChoice:undefined} key={c.id} aria-keyshortcuts={'ABCD'[index]} aria-label={reverse?'Flag '+ 'ABCD'[index]:undefined} onClick={()=>submit(c.name)} aria-disabled={blocked} className={picked===c.name?(feedback==='revealed'?'correct':feedback||''):''}>
            <span className="choice-letter" aria-hidden="true">{'ABCD'[index]}</span><span className="choice-name">{reverse?<img className="choice-flag" src={'/flags/'+c.id+'.svg'} alt="" draggable="false"/>:c.name}</span><span className={'choice-feedback '+(picked===c.name?feedback||'':'')} aria-hidden="true">{picked===c.name && feedback && <Icon name={feedback==='correct'||feedback==='revealed'?'check':'close'} size={19}/>}</span>
          </button>)}
        </div>}</div>
        <div className="hint-area" hidden={mode!=='type'||exam}><LetterHint key={roundKey+'-'+round.target.id} name={round.target.name} solved={blocked} count={hintCount} onReveal={()=>{attempts.current.hints++;setHintCount(n=>n+1)}}/></div>
        </div>
        <div className="practice-actions">
          {feedback==='revealed'?<><span className="revealed-answer">Answer: {round.target.name}</span><button className="hint-button" onClick={event=>{event.currentTarget.disabled=true;advance();}}>Next country <Icon name="next" size={18}/></button></>:<>
            <button className="hint-button" disabled={blocked} onClick={skip}>Skip <Icon name="next" size={18}/></button>
            {!exam&&<button className="hint-button" disabled={blocked} onClick={reveal}>Reveal answer</button>}
          </>}
        </div>
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{msg}</span>
      </section></>}
    </main>
    <Help dialog={help}/>
    <Settings dialog={settingsDialog} settings={settings} onApply={applySettings}/>
    <Statistics dialog={statsDialog} stats={stats} settings={settings} mode={mode} onImport={next=>{latestStats.current=next;setStats(next)}}/>
    <Explorer dialog={explorerDialog} stats={stats} settings={settings} mode={mode} open={explorerOpen} onClose={()=>setExplorerOpen(false)}/>
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
