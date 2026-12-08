import React, {lazy,Suspense,useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import countries from './countries.json';
import {matchesName} from './game';
import {Icon} from './Icons';
import {SatelliteMap} from './SatelliteMap';
import {forcedChoice,clueNames,practiceNames,loadSettings,loadStats,loadSession,eligible,skillKey,isDue,nextPracticeRound,flexibleMatch,finiteSession,sessionLimit,progressBackup,parseProgressBackup} from './learning';
import './styles.css';

import {Help,Settings} from './components/Dialogs';
const Statistics=lazy(()=>import('./components/Statistics'));
const Explorer=lazy(()=>import('./components/Explorer'));
import {Flag,CountryOutline,LetterHint} from './components/Clues';
import {PracticeTools} from './components/PracticeTools';
import {ClueComparison} from './components/LearningInsights';
import {Completion} from './components/Completion';
import {Challenge} from './components/Challenge';
import {RegionalMap} from './components/RegionalMap';
import {materialise,retryDeck,buildChallenge,encodeChallenge,decodeChallenge} from './engine/decks';
import {useMobileKeyboard} from './hooks/useMobileKeyboard';
import {prepareRoundAssets} from './engine/assets';
import {readSnapshot,writeSnapshot,readDraft,writeDraft} from './storage/snapshot';
import {initialSession,reduceSession,serializeSession} from './engine/session';

function readRoute(){
  const value=window.location.hash.slice(1);
  if(value.startsWith('challenge/'))return value;
  if(value==='progress'||value==='explore'||/^explore\/[a-z]{2}$/.test(value))return value;
  return 'practice';
}
function waitsForNext(s){
  return s.settings.practice!=='exam'&&(s.outcome==='reveal'||
    (s.settings.clue==='locate'&&['correct','wrong'].includes(s.outcome))||
    (s.outcome==='correct'&&s.attempts.confusions.length>0));
}
function App() {
  const [theme,setTheme] = useState(()=>document.documentElement.dataset.theme);
  useEffect(()=>{
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme==='dark'?'#101112':'#f7f8f2';
    try { localStorage.setItem('flags-theme',theme); } catch {}
  },[theme]);
  const themeLabel = theme==='dark'?'Switch to light mode':'Switch to dark mode';

  const token=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random();
  const dailySlots=useRef({});
  const dailyKey=(settings,mode)=>settings.region+'/'+skillKey(settings,mode);
  const [session,setSession]=useState(()=>{
    const saved=readSnapshot();
    dailySlots.current=saved?.daily && typeof saved.daily==='object'?saved.daily:{};
    const legacySettings=loadSettings();
    const settings=saved?loadSettings(saved.session.settings):legacySettings;
    let mode='type';
    try{mode=forcedChoice(settings.clue)||(saved?.session.mode??localStorage.getItem('flags-answer-mode'))==='choice'?'choice':'type';}catch{}
    let stats=loadStats();
    try{stats=parseProgressBackup(progressBackup(saved?.stats??stats),countries);}catch{
      try{stats=parseProgressBackup(progressBackup(stats),countries);}catch{stats={skills:{},streak:0,bestStreak:0};}
    }
    const restored=loadSession(countries,settings,mode,saved?.session);
    if(restored){const draft=readDraft(restored);if(draft!==null&&!restored.outcome)restored.guess=draft;}
    return initialSession({settings,mode,stats,round:restored?.round??nextPracticeRound(countries,settings,stats,mode),restored,roundToken:token()});
  });
  const current=useRef(session);
  const [storageError,setStorageError]=useState(false);
  const failedSnapshot=useRef(false);
  function persist(next,draftOnly=false){
    const ok=draftOnly?writeDraft(next.roundToken,next.guess):writeSnapshot(serializeSession(next),next.stats,undefined,dailySlots.current);
    if(!draftOnly)failedSnapshot.current=!ok;
    setStorageError(!ok||failedSnapshot.current);
  }
  function dispatch(action){
    const next=reduceSession(current.current,action);
    if(next===current.current)return next;
    current.current=next;setSession(next);
    // A round outcome and its statistics are committed in one storage write.
    // Typing only writes the small draft record, not the entire learning history.
    persist(next,action.type==='GUESS');
    return next;
  }
  const {settings,stats,mode,visited,completed,roundNumber,round,roundKey,guess,feedback,picked,attempts,outcome}=session;
  const hintCount=attempts.hints;
  const exam=settings.practice==='exam';
  const finite=Boolean(session.deck)||finiteSession(settings);
  const locate=settings.clue==='locate';
  const reverse=settings.clue==='reverse';
  const [route,setRoute]=useState(readRoute);
  const screen=exam&&!completed&&!route.startsWith('challenge/')?'practice':route.split('/')[0];
  const routeRef=useRef(screen);routeRef.current=screen;
  function navigate(next){
    if(current.current.settings.practice==='exam'&&!current.current.completed&&next!=='practice')return;
    const hash=next==='practice'?'':'#'+next;
    if(location.hash!==hash)window.history.pushState(null,'',location.pathname+location.search+hash);
    setRoute(next);window.scrollTo(0,0);
  }
  useEffect(()=>{const sync=()=>setRoute(readRoute());window.addEventListener('popstate',sync);window.addEventListener('hashchange',sync);return ()=>{window.removeEventListener('popstate',sync);window.removeEventListener('hashchange',sync);};},[]);
  useEffect(()=>{if(exam&&!completed&&route!=='practice'&&!route.startsWith('challenge/'))navigate('practice');},[exam,completed,route]);
  const challengeCode=route.startsWith('challenge/')?route.slice(10):'';
  const invitation=useMemo(()=>decodeChallenge(challengeCode,countries),[challengeCode]);
  const pool=eligible(countries,settings);
  const limit=session.deck?.length??sessionLimit(settings,pool);
  const history=stats.skills[skillKey(settings,mode)]??{};
  const dueCount=settings.practice==='adaptive'?pool.filter(c=>isDue(history[c.id])).length:0;
  const newCount=settings.practice==='adaptive'?pool.filter(c=>!history[c.id]).length:0;
  const nextRound=useRef(null);
  const timer=useRef();
  const advancing=useRef(null);
  const input=useRef(null);
  useMobileKeyboard(input,mode,completed,screen==='practice');
  const firstChoice=useRef(null);
  const help=useRef(null);
  const settingsDialog=useRef(null);
  const modalOpen=()=>routeRef.current!=='practice'||help.current?.open||settingsDialog.current?.open;
  const shouldFocus=useRef(false);
  function selectNext(s){
    if(s.deck)return materialise(s.deck[s.visited.length+1],countries);
    return nextPracticeRound(countries,s.settings,s.stats,s.mode,[...s.visited,s.round.target.id],s.round.target.id);
  }
  function prepare(s){
    if(s.completed)return;
    const next=selectNext(s);
    nextRound.current={token:s.roundToken,round:next,ready:prepareRoundAssets(next,s.settings.clue)};
  }
  useEffect(()=>{
    if(!session.completed&&!session.outcome&&!['adaptive','mistakes','confusions'].includes(settings.practice)&&settings.difficulty!=='similar')prepare(session);
  },[roundKey,mode,settings,completed]);
  useEffect(()=>{
    persist(current.current);
    const s=current.current;
    if(s.outcome&&!s.completed&&!waitsForNext(s))advance(s);
    return ()=>clearTimeout(timer.current);
  },[]);
  useEffect(()=>{
    if(shouldFocus.current&&!modalOpen()&&!completed)(mode==='type'?input.current:firstChoice.current)?.focus({preventScroll:true});
    shouldFocus.current=false;
  },[roundKey,mode,completed]);
  function setAnswerMode(next){
    const s=current.current;
    if(s.mode===next||s.outcome||s.settings.practice==='exam'||forcedChoice(s.settings.clue)||s.deck||s.kind==='daily')return;
    clearTimeout(timer.current);dispatch({type:'MODE',mode:next});
  }
  function startSession(nextSettings=settings,requestedMode=current.current.mode,plan={},restored=null){
    clearTimeout(timer.current);nextRound.current=null;
    const s=current.current;
    if(s.kind==='daily'&&!s.completed)dailySlots.current[dailyKey(s.settings,s.mode)]=serializeSession(s);
    const nextMode=plan.deck?.[0]?.mode??(forcedChoice(nextSettings.clue)?'choice':requestedMode);
    if(plan.kind==='daily'||restored?.kind==='daily')delete dailySlots.current[dailyKey(nextSettings,nextMode)];
    const round=restored?.round??materialise(plan.deck?.[0],countries)??nextPracticeRound(countries,nextSettings,s.stats,nextMode);
    const next=dispatch({type:'START',settings:nextSettings,mode:nextMode,round,roundToken:token(),plan,restored});
    if(restored?.outcome&&!waitsForNext(next))advance(next);
  }
  function storedDaily(skill){
    const s=current.current,key=s.settings.region+'/'+skill;
    if(s.kind==='daily'&&!s.completed&&dailyKey(s.settings,s.mode)===key)return s;
    const saved=dailySlots.current[key];
    return saved?.kind==='daily'&&!saved.completed?loadSession(countries,loadSettings(saved.settings),saved.mode,saved):null;
  }
  function dailyPractice(skill,saved=storedDaily(skill)){
    navigate('practice');
    if(saved===current.current){document.querySelector('.practice .answer-card')?.scrollIntoView({block:'nearest'});return;}
    if(saved){startSession(saved.settings,saved.mode,{},saved);return;}
    const [clue,answerMode]=skill.split('-');
    startSession({...current.current.settings,clue,practice:'adaptive',length:'10'},answerMode,{kind:'daily'});
  }
  function retry(){
    const s=current.current,deck=retryDeck(s,countries);
    if(deck.length)startSession({...s.settings,practice:'random'},deck[0].mode,{kind:'retry',deck});
  }
  function shareChallenge(){
    const code=encodeChallenge(buildChallenge(current.current,countries));
    navigate('challenge/'+code);
  }
  function playChallenge(){
    if(!invitation)return;
    navigate('practice');
    startSession(invitation.settings,invitation.deck[0].mode,{kind:'challenge',deck:invitation.deck,opponentScore:invitation.score});
  }
  function leaveSession(){
    startSession({...settings,practice:'random',length:'all'});
  }
  function restart(){
    startSession(settings,mode,{kind:session.kind,deck:session.deck,opponentScore:session.opponentScore});
  }
  function applySettings(next){
    if(JSON.stringify(next)!==JSON.stringify(current.current.settings))startSession(next);
  }
  async function advance(s=current.current){
    if(!s.outcome||s.completed||advancing.current===s.roundToken)return;
    advancing.current=s.roundToken;
    let upcoming=nextRound.current?.token===s.roundToken?nextRound.current:null;
    if(!upcoming){const next=selectNext(s);upcoming={round:next,ready:prepareRoundAssets(next,s.settings.clue)};}
    await Promise.race([upcoming.ready,new Promise(resolve=>setTimeout(resolve,400))]);
    if(current.current.roundToken===s.roundToken){
      shouldFocus.current=true;
      dispatch({type:'ADVANCE',roundToken:s.roundToken,round:upcoming.round,nextToken:token()});
    }
    if(advancing.current===s.roundToken)advancing.current=null;
  }
  function finish(result,value,confusedId){
    const s=current.current;
    if(s.outcome||s.completed)return;
    clearTimeout(timer.current);
    const next=dispatch({type:'FINISH',outcome:result,value,confusedId,now:Date.now()});
    // Select once, using the just-committed outcome, and preload that exact round.
    if(['adaptive','mistakes','confusions'].includes(next.settings.practice)||next.settings.difficulty==='similar')prepare(next);
    if(waitsForNext(next))return;
    if(result==='correct'&&next.settings.practice!=='exam')timer.current=setTimeout(()=>advance(next),1000);
    else advance(next);
  }
  function skip(){finish('skip');}
  function reveal(){if(current.current.settings.practice!=='exam')finish('reveal');}
  function submit(value){
    const s=current.current;
    if(s.outcome||s.completed)return;
    clearTimeout(timer.current);
    if(value===''){
      dispatch({type:'EMPTY'});input.current?.focus();
      timer.current=setTimeout(()=>dispatch({type:'CLEAR',roundToken:s.roundToken}),1600);
      return;
    }
    const correct=s.mode==='type'&&s.settings.spelling==='flexible'?flexibleMatch(value,s.round.target.name):matchesName(value,s.round.target.name);
    const confusedId=correct?undefined:countries.find(c=>c.id!==s.round.target.id&&flexibleMatch(value,c.name))?.id;
    if(correct||s.settings.practice==='exam'){finish(correct?'correct':'wrong',value,confusedId);return;}
    dispatch({type:'WRONG',value,confusedId});
    if(s.mode==='type')input.current?.select();
    timer.current=setTimeout(()=>dispatch({type:'CLEAR',roundToken:s.roundToken}),1500);
  }
  useEffect(()=>{
    if(mode!=='choice'||completed||locate)return;
    function onKey(event){
      if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||modalOpen())return;
      if(event.target instanceof HTMLElement&&(event.target.isContentEditable||event.target.closest('input,textarea,select')))return;
      const index=['a','b','c','d'].indexOf(event.key.toLowerCase()),s=current.current;
      if(index<0||s.outcome||s.completed)return;
      event.preventDefault();submit(s.round.choices[index].name);
    }
    window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
  },[mode,completed,locate]);
  const msg = feedback==='correct'?'Correct!':feedback==='incorrect'?'Incorrect. Try again.':feedback==='empty'?'Enter a country name.':feedback==='revealed'?'The answer is '+round.target.name+'.':'';
  const blocked=!!outcome&&!completed;
  const mapFeedback=locate&&!exam&&blocked&&outcome!=='skip';
  const activeSkill=skillKey(settings,mode);
  const dailyCount=skill=>storedDaily(skill)?.visited.length??null;
  const latestDaily=Object.values(dailySlots.current).at(-1);
  const homeDaily=storedDaily(activeSkill)??(latestDaily?.kind==='daily'?loadSession(countries,loadSettings(latestDaily.settings),latestDaily.mode,latestDaily):null);
  const savedCount=homeDaily?.visited.length??null;
  const comparisonReady=!locate&&!exam&&waitsForNext(session)&&attempts.confusions.length>0;
  return <>
    <main className="practice" hidden={screen!=='practice'}>
      <section className="intro" aria-labelledby="prompt">
        <div className="round-bar">
          <div className="round" aria-live="polite" aria-atomic="true"><span aria-hidden="true"/><span>Round {String(roundNumber).padStart(2,'0')}</span></div>
          <PracticeTools theme={theme} themeLabel={themeLabel} count={pool.length} locked={blocked||(session.kind==='challenge'&&!completed)} exam={exam&&!completed} onExplorer={()=>navigate('explore')} onHelp={()=>help.current.showModal()} onSettings={()=>settingsDialog.current.showModal()} onStats={()=>navigate('progress')} onToggleTheme={()=>setTheme(theme==='dark'?'light':'dark')}/>
        </div>
        <div className="practice-heading"><h1 id="prompt">{completed?'Practice complete':locate?'Find it on the map':reverse?'Select the flag':'Name the country'}<span>.</span></h1>
          {!completed&&<div className="quick-practice">
            {!exam&&session.kind!=='daily'&&<button onClick={()=>dailyPractice(activeSkill,homeDaily)}>{savedCount===null?'Daily practice · 10 countries':'Continue daily practice · '+savedCount+'/10'}</button>}
            {!exam&&<button onClick={shareChallenge}>Challenge someone</button>}
            {session.kind&&<button onClick={leaveSession}>{session.kind==='daily'?'Pause daily practice':'Leave '+session.kind}</button>}
          </div>}
        </div>
        {(settings.region!=='World'||settings.clue!=='both'||settings.practice!=='random'||finite)&&<p className="practice-context">{session.kind==='retry'?'Exact retry · ':session.kind==='challenge'?'Challenge · ':session.kind==='daily'?'Daily · ':''}{settings.region} · {settings.clue==='both'?'Flag + map':clueNames[settings.clue]}{settings.practice==='random'?'':' · '+practiceNames[settings.practice]}{finite?' · '+visited.length+'/'+limit+' completed':''}{settings.practice==='adaptive'?' · '+dueCount+' due / '+newCount+' new':''}</p>}
      </section>
      {storageError&&<p role="alert" className="storage-warning">Progress could not be saved on this device. Export your progress before closing the app.</p>}
      {completed?<Completion session={session} limit={limit} onRetry={retry} onShare={shareChallenge} onRestart={restart} onLeave={leaveSession}/>:<>
      <div className={'clues clues-'+settings.clue} key={roundKey+'-'+round.target.id}>
        {['both','flag'].includes(settings.clue)&&<figure className="clue flag-clue">
          <Flag country={round.target}/>
        </figure>}
        {['both','map'].includes(settings.clue)&&<figure className="clue">
          <SatelliteMap country={round.target}/>
        </figure>}
        {settings.clue==='outline'&&<CountryOutline country={round.target}/>}
        {locate&&<div className="locate-clue"><h2>{round.target.name}</h2>
          <RegionalMap target={round.target} selectedId={attempts.confusions.at(-1)} reveal={mapFeedback} locked={blocked}
            onPick={c=>finish(c.id===round.target.id?'correct':'wrong',c.name,c.id===round.target.id?undefined:c.id)}/>
        </div>}
        {reverse&&<div className="reverse-prompt">{round.target.name}</div>}
      </div>
      <section className="answer-card" aria-label="Answer">
        <div className="answer-layout" hidden={locate}>
        <div className="answer-top">
          <div className="mode-switch" role="group" aria-label="Answer mode" hidden={reverse||session.kind==='challenge'}>
            <button aria-pressed={mode==='type'} onClick={()=>setAnswerMode('type')} aria-disabled={blocked||exam||!!session.deck||session.kind==='daily'}><Icon name="keyboard" size={18}/>Type answer</button>
            <button aria-pressed={mode==='choice'} onClick={()=>setAnswerMode('choice')} aria-disabled={blocked||exam||!!session.deck||session.kind==='daily'}><Icon name="grid" size={18}/>Multiple choice</button>
          </div>
        </div>
        <div className="answer-body">{mode==='type'? <form onSubmit={e=>{e.preventDefault();if(!e.nativeEvent.isComposing)submit(guess)}}>
          <label className="sr-only" htmlFor="country-name">Enter the country name exactly</label>
          <div className="entry-row">
            <div className="answer-field">
            <input id="country-name" ref={input} type="text" maxLength={1000} value={guess} placeholder={feedback==='empty'?'Enter a country name…':'Enter the country name exactly…'} aria-invalid={feedback==='incorrect' || feedback==='empty'} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck="false" enterKeyHint="go" readOnly={blocked}
              className={feedback || ''} onKeyDown={e=>{if(e.key==='Enter' && (e.nativeEvent.isComposing || e.nativeEvent.keyCode===229))e.preventDefault()}}
              onChange={e=>{clearTimeout(timer.current);dispatch({type:'GUESS',value:e.target.value})}}/>
            {feedback && <span className={'field-feedback '+feedback} aria-hidden="true"><span className="feedback-word">{feedback==='correct'?'Correct':feedback==='incorrect'?'Try again':feedback==='revealed'?'Revealed':'Required'}</span><Icon name={feedback==='correct'||feedback==='revealed'?'check':feedback==='incorrect'?'close':'info'} size={19}/></span>}
            </div>
            <button className="submit" type="submit" aria-label="Check answer" aria-disabled={blocked}><span>Check<span className="submit-long"> answer</span></span><Icon name="enter" size={18}/></button>
          </div>
        </form>:<div className={'choices'+(reverse?' flag-choices':'')} role="group" aria-label={reverse?'Flag choices':'Country choices'}>
          {round.choices.map((c,index)=><button ref={index===0?firstChoice:undefined} key={c.id} aria-keyshortcuts={'ABCD'[index]} aria-label={reverse?'Flag '+ 'ABCD'[index]:undefined} onClick={()=>submit(c.name)} aria-disabled={blocked} className={picked===c.name?(feedback==='revealed'?'correct':feedback||''):''}>
            <span className="choice-letter" aria-hidden="true">{'ABCD'[index]}</span><span className="choice-name">{reverse?<img className="choice-flag" src={'/flags/'+c.id+'.svg'} alt="" draggable="false"/>:c.name}</span><span className={'choice-feedback '+(picked===c.name?feedback||'':'')} aria-hidden="true">{picked===c.name && feedback && <Icon name={feedback==='correct'||feedback==='revealed'?'check':'close'} size={19}/>}</span>
          </button>)}
        </div>}</div>
        <div className="hint-area" hidden={mode!=='type'||exam}><LetterHint key={roundKey+'-'+round.target.id} name={round.target.name} solved={blocked} count={hintCount} onReveal={()=>dispatch({type:'HINT'})}/></div>
        </div>
        <div className="practice-actions">
          {mapFeedback?<><strong>{outcome==='correct'?'Correct!':outcome==='reveal'?'Location revealed':'Incorrect location'}</strong><button className="hint-button" onClick={()=>advance()}>Next country <Icon name="next" size={18}/></button></>:(feedback==='revealed'||comparisonReady)?<><span className="revealed-answer">Answer: {round.target.name}</span><button className="hint-button" onClick={()=>advance()}>Next country <Icon name="next" size={18}/></button></>:<>
            <button className="hint-button" disabled={blocked} onClick={skip}>Skip <Icon name="next" size={18}/></button>
            {!exam&&<button className="hint-button" disabled={blocked} onClick={reveal}>Reveal answer</button>}
          </>}
        </div>
        {comparisonReady&&<ClueComparison clue={settings.clue} target={round.target} otherIds={attempts.confusions}/>}
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{msg}</span>
      </section></>}
    </main>
    <Help dialog={help}/>
    <Settings dialog={settingsDialog} settings={settings} onApply={applySettings}/>
    {screen!=='practice'&&<Suspense fallback={<main className="secondary-screen" role="status">Loading…</main>}>
      {screen==='challenge'?<Challenge key={challengeCode} code={challengeCode} challenge={invitation} onStart={playChallenge} onClose={()=>navigate('practice')}/>:screen==='progress'?<Statistics dailyCount={dailyCount} onDaily={dailyPractice} stats={stats} settings={settings} mode={mode} onImport={next=>dispatch({type:'IMPORT',stats:next})} onClose={()=>navigate('practice')} navigate={navigate}/>:<Explorer stats={stats} settings={settings} mode={mode} countryId={route.split('/')[1]} onClose={()=>navigate('practice')} navigate={navigate}/>}
    </Suspense>}
  </>;
}
createRoot(document.getElementById('root')).render(<App/>);
