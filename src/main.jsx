import React, {lazy,Suspense,useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import countries from './countries.json';
import {matchesName} from './game';
import {Icon} from './Icons';
import {SatelliteMap} from './SatelliteMap';
import {defaultSettings,emptyStats,activeClue,forcedChoice,clueNames,practiceNames,loadSettings,loadStats,loadSession,eligible,skillKey,isDue,nextPracticeRound,flexibleMatch,finiteSession,sessionLimit,progressBackup,parseProgressBackup} from './learning';
import './styles.css';

import {Settings} from './components/Dialogs';
import {useRoom} from './components/RoomEntry';
const Statistics=lazy(()=>import('./components/Statistics'));
const Explorer=lazy(()=>import('./components/Explorer'));
const Games=lazy(()=>import('./components/Games'));
import {readGameResults,saveGameResult,clearGameResults,quizResult,spotResult} from './engine/game-results';
import {clearGames,newSpot,newAroundTheWorld,readGame,writeGame,spotAnswered} from './engine/games';
import {Flag,LetterHint} from './components/Clues';
import {createFlagFactRotation,factsPerCountry} from './engine/flag-fact-rotation';
import {MainNavigation,NavigationContext} from './components/Screen';
import {readRoute,activeGameForRoute,gameRoute,gameForRoute} from './engine/routes';
import {ClueComparison} from './components/LearningInsights';
import {Completion} from './components/Completion';
import {Challenge} from './components/Challenge';
import {RegionalMap} from './components/RegionalMap';
import {materialise,retryDeck,buildChallenge,encodeChallenge,decodeChallenge,targetedDeck} from './engine/decks';
import {useMobileKeyboard} from './hooks/useMobileKeyboard';
import {prepareRoundAssets} from './engine/assets';
import {readSnapshot,writeSnapshot,readDraft,writeDraft} from './storage/snapshot';
import {openLedger,readLedger,replaceLedger,appendRound,ledgerStats,isLedgerEvent,readTab,writeTab,clearObsoleteEvents} from './storage/ledger';
import {initialSession,reduceSession,serializeSession} from './engine/session';

// Facts are optional: a failed download must not interrupt the quiz.
const loadFlagFacts=()=>import('./components/FlagFacts').then(
  ({FlagFacts})=>({default:FlagFacts}),
  ()=>({default:()=>null}),
);
const FlagFacts=lazy(loadFlagFacts);

function waitsForNext(s){
  return s.settings.practice!=='exam'&&(s.outcome==='reveal'||
    (activeClue(s)==='locate'&&['correct','wrong'].includes(s.outcome))||
    (s.outcome==='correct'&&s.attempts.confusions.length>0));
}
function App() {
  const [theme,setTheme] = useState(()=>{
    try{const saved=localStorage.getItem('flags-theme');if(['light','dark','system'].includes(saved))return saved;}catch{}
    return document.documentElement.dataset.theme;
  });
  const [showFacts,setShowFacts]=useState(()=>{try{return localStorage.getItem('flags-show-facts')!=='false';}catch{return true;}});
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)');
    function apply(){
      const resolved=theme==='system'?(media.matches?'dark':'light'):theme;
      document.documentElement.dataset.theme=resolved;
      document.querySelector('meta[name="theme-color"]').content=resolved==='dark'?'#101112':'#f7f8f2';
    }
    apply();
    if(theme==='system')media.addEventListener('change',apply);
    try{localStorage.setItem('flags-theme',theme);}catch{}
    return ()=>media.removeEventListener('change',apply);
  },[theme]);
  useEffect(()=>{try{localStorage.setItem('flags-show-facts',String(showFacts));}catch{}},[showFacts]);

  const token=()=>globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random();
  const dailySlots=useRef({});
  const returnStack=useRef([]);
  const quizStarted=useRef(false);
  const ledgerRef=useRef(null);
  const pendingEvents=useRef([]);
  const transitionGeneration=useRef(0);
  const dailyKey=(settings,mode)=>settings.region+'/'+skillKey(settings,mode);
  const [session,setSession]=useState(()=>{
    const shared=readSnapshot();
    let base=loadStats();
    try{base=parseProgressBackup(progressBackup(shared?.stats??base),countries);}catch{base=emptyStats();}
    const ledger=openLedger(base);
    ledgerRef.current=ledger;
    const tab=readTab();
    const saved=tab?.epoch===ledger.epoch?tab:(shared?.epoch===ledger.epoch||(!shared?.epoch&&ledger.epoch==='migration-v1'))?shared:null;
    dailySlots.current=saved?.daily && typeof saved.daily==='object'?saved.daily:{};
    returnStack.current=Array.isArray(saved?.returnStack)?saved.returnStack:[];
    const savedSettings=saved?loadSettings(saved.session.settings,saved.session.kind):ledger.epoch==='migration-v1'?loadSettings():defaultSettings;
    let mode='type';
    try{mode=forcedChoice(savedSettings.clue)||(saved?.session.mode??(ledger.epoch==='migration-v1'?localStorage.getItem('flags-answer-mode'):null))==='choice'?'choice':'type';}catch{}
    let stats=base;
    try{stats=ledgerStats(ledger);}catch{}
    const restored=saved?loadSession(countries,savedSettings,mode,saved.session):ledger.epoch==='migration-v1'&&!shared?loadSession(countries,savedSettings,mode):null;
    const settings=restored?savedSettings:loadSettings(savedSettings);
    quizStarted.current=readRoute()==='practice'||Boolean(restored&&saved?.quizStarted!==false);
    if(restored){let draft=null;try{draft=readDraft(restored,sessionStorage);}catch{}if(draft===null&&!saved?.epoch)draft=readDraft(restored);if(draft!==null&&!restored.outcome)restored.guess=draft;}
    return initialSession({settings,mode,stats,round:restored?.round??nextPracticeRound(countries,settings,stats,mode),restored,roundToken:token()});
  });
  const current=useRef(session);
  // Keep the last solved flag readable after automatic round advancement.
  // This is ephemeral feedback, not part of progress or the shared ledger.
  const factRotation=useRef(null);
  if(!factRotation.current){
    let storage;try{storage=localStorage;}catch{}
    factRotation.current=createFlagFactRotation(storage);
  }
  function shownFact(id,rotate=false){
    return {id,index:rotate?factRotation.current.next(id,factsPerCountry):factRotation.current.last(id,factsPerCountry)};
  }
  const [lastCorrect,setLastCorrect]=useState(()=>session.outcome==='correct'?shownFact(session.round.target.id):null);
  function anotherFact(){
    if(lastCorrect)setLastCorrect(shownFact(lastCorrect.id,true));
  }
  const [storageError,setStorageError]=useState(false);
  const failedSnapshot=useRef(false);
  function activeLedger(){
    const ledger=readLedger();
    if(ledger&&ledger.epoch!==ledgerRef.current.epoch){window.location.reload();return null;}
    return ledger??ledgerRef.current;
  }
  function syncProgress(next){
    const ledger=activeLedger();
    if(!ledger)return next;
    try{
      pendingEvents.current=pendingEvents.current.filter(event=>!appendRound(ledger.epoch,event));
      return pendingEvents.current.length?next:{...next,stats:ledgerStats(ledger)};
    }catch{return next;}
  }
  function persist(next,draftOnly=false,mirror=true){
    const ledger=activeLedger();
    if(!ledger)return;
    let ok=false;
    if(draftOnly){try{ok=writeDraft(next.roundToken,next.guess,sessionStorage);}catch{}}
    else{
      const data={version:2,epoch:ledger.epoch,session:serializeSession(next),stats:next.stats,daily:dailySlots.current,returnStack:returnStack.current,quizStarted:quizStarted.current};
      const tabOk=writeTab(data);
      if(!next.outcome){try{writeDraft(next.roundToken,next.guess,sessionStorage);}catch{}}
      const sharedOk=mirror?writeSnapshot(data.session,data.stats,undefined,data.daily,{epoch:data.epoch,returnStack:data.returnStack,quizStarted:data.quizStarted}):true;
      ok=tabOk&&sharedOk&&!!readLedger()&&!pendingEvents.current.length;
      failedSnapshot.current=!ok;
    }
    setStorageError(!ok||failedSnapshot.current);
  }
  function dispatch(action){
    if(!activeLedger())return current.current;
    const before=current.current;
    let next=reduceSession(before,action);
    if(next===before)return next;
    if(action.type==='START')setLastCorrect(next.outcome==='correct'?shownFact(next.round.target.id):null);
    if(action.type==='FINISH'){
      if(action.outcome==='correct'&&next.outcome==='correct')setLastCorrect(shownFact(before.round.target.id,true));
      pendingEvents.current.push({id:token(),roundToken:before.roundToken,skill:skillKey({...before.settings,clue:activeClue(before)},before.mode),country:before.round.target.id,result:{...next.attempts,outcome:action.outcome},now:action.now});
    }
    if(action.type!=='GUESS')next=syncProgress(next);
    current.current=next;setSession(next);persist(next,action.type==='GUESS');
    return next;
  }
  useEffect(()=>{
    const sync=e=>{
      if(!isLedgerEvent(e.key)||!activeLedger())return;
      const next=syncProgress(current.current);
      current.current=next;setSession(next);if(routeRef.current!=='home')persist(next,false,false);
    };
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[]);
  function replaceProgress(stats,reset=false,importedResults){
    const oldEpoch=ledgerRef.current.epoch;
    const results=reset?[]:importedResults??readGameResults(oldEpoch,countries);
    const games=reset?[]:['spot','aroundtheworld'].map(kind=>[kind,readGame(kind,oldEpoch,countries)]);
    const ledger=replaceLedger(stats);
    if(!ledger){setStorageError(true);return false;}
    ledgerRef.current=ledger;pendingEvents.current=[];
    clearObsoleteEvents(ledger.epoch);
    const recordsSaved=results.every(result=>saveGameResult(ledger.epoch,result,countries));
    if(recordsSaved)clearGameResults(ledger.epoch);
    for(const [kind,state] of games)if(state)writeGame(kind,ledger.epoch,state);
    if(reset){
      transitionGeneration.current++;clearTimeout(timer.current);nextRound.current=null;advancing.current=null;
      viewMemory.current={};scrollPositions.current={};
      dailySlots.current={};returnStack.current=[];quizStarted.current=false;factRotation.current.clear();clearGames();setLastCorrect(null);
      setTheme('dark');setShowFacts(true);
      try{localStorage.setItem('flags-theme','dark');localStorage.setItem('flags-show-facts','true');localStorage.removeItem('field-atlas-theme');}catch{}
      try{for(const key of ['flags-learning-settings-v1','flags-learning-stats-v1','flags-session-v1','flags-draft-v2','flags-answer-mode'])localStorage.removeItem(key);sessionStorage.removeItem('flags-draft-v2');}catch{}
      const next=initialSession({settings:defaultSettings,mode:'type',stats,round:nextPracticeRound(countries,defaultSettings,stats,'type'),roundToken:token()});
      current.current={...next,roundKey:current.current.roundKey+1};setSession(current.current);persist(current.current);
      navigate('home',{replace:true});
    }else{
      const next={...current.current,stats};
      current.current=next;setSession(next);persist(next);
    }
    if(!recordsSaved)setStorageError(true);
    return recordsSaved;
  }
  const {settings,stats,mode,visited,completed,roundNumber,round,roundKey,guess,feedback,picked,attempts,outcome}=session;
  const hintCount=attempts.hints;
  const exam=settings.practice==='exam';
  const finite=Boolean(session.deck)||finiteSession(settings);
  const clue=activeClue(session);
  const study=settings.clue==='study';
  const locate=clue==='locate';
  const reverse=clue==='reverse';
  const [route,setRoute]=useState(()=>readRoute());
  const viewMemory=useRef({}),scrollPositions=useRef({}),currentRoute=useRef(route);
  useEffect(()=>{const old=window.history.scrollRestoration;window.history.scrollRestoration='manual';return ()=>{window.history.scrollRestoration=old;};},[]);
  const screen=route.split('/')[0];
  const friendsScreen=screen==='games'&&['friends','worldfriends'].includes(route.split('/')[1]);
  const friendsRoom=useRoom(friendsScreen);
  const needsRoom=friendsScreen&&Boolean(import.meta.env.VITE_MULTIPLAYER_URL)&&!friendsRoom.session&&!friendsRoom.busy;
  const inviteCode=friendsScreen?route.split('/')[2]:undefined;
  const canShowFacts=screen==='practice'&&showFacts&&!study&&(!exam||completed);
  useEffect(()=>{
    if(canShowFacts)void loadFlagFacts();
  },[canShowFacts]);
  const [activeGame,setActiveGame]=useState(()=>activeGameForRoute(readRoute(),window.history.state?.game));
  const activeGameRef=useRef(activeGame);
  const routeRef=useRef(screen);routeRef.current=screen;
  function updateRoute(next,game){
    if(currentRoute.current!==next){scrollPositions.current[currentRoute.current]=window.scrollY;currentRoute.current=next;}
    activeGameRef.current=game;setActiveGame(game);setRoute(next);
  }
  function navigate(next,{replace=false}={}){
    if(next==='new-game'){openNewGame();return;}
    if(next==='settings'){openSettings();return;}
    if(next==='return-game')next=activeGameRef.current??'home';
    if(activeGameRef.current==='practice'&&current.current.settings.practice==='exam'&&!current.current.completed&&/^(progress|explore)(\/|$)/.test(next))return;
    const game=activeGameForRoute(next,activeGameRef.current);
    const state={flagsView:next,game};
    if(window.history.state?.flagsView!==next)window.history[replace?'replaceState':'pushState'](state,'','/');
    else if(window.history.state?.game!==game||location.pathname!=='/'||location.search||location.hash)window.history.replaceState(state,'','/');
    updateRoute(next,game);
    if(next==='practice'||next==='home')window.scrollTo(0,0);
  }
  useEffect(()=>{
    const sync=()=>{
      let next=readRoute(),game=activeGameForRoute(next,window.history.state?.game);
      if(game==='practice'&&current.current.settings.practice==='exam'&&!current.current.completed&&/^(progress|explore)(\/|$)/.test(next)){next='practice';game='practice';}
      window.history.replaceState({flagsView:next,game},'','/');
      updateRoute(next,game);
      if(settingsDialog.current?.open)settingsDialog.current.close();
      if(next!=='home'&&newGameDialog.current?.open)newGameDialog.current.close();
    };
    sync();
    window.addEventListener('popstate',sync);window.addEventListener('hashchange',sync);
    return ()=>{window.removeEventListener('popstate',sync);window.removeEventListener('hashchange',sync);};
  },[]);
  const challengeCode=route.startsWith('challenge/')?route.slice(10):'';
  const invitation=useMemo(()=>decodeChallenge(challengeCode,countries),[challengeCode]);
  const pool=eligible(countries,settings);
  const limit=session.deck?.length??sessionLimit(settings,pool);
  const skillHistory=stats.skills[skillKey({...settings,clue},mode)]??{};
  const dueCount=settings.practice==='adaptive'?pool.filter(c=>isDue(skillHistory[c.id])).length:0;
  const newCount=settings.practice==='adaptive'?pool.filter(c=>!skillHistory[c.id]).length:0;
  const nextRound=useRef(null);
  const timer=useRef();
  const advancing=useRef(null);
  const input=useRef(null);
  useMobileKeyboard(input,mode,completed,screen==='practice'&&!study);
  const firstChoice=useRef(null);
  const settingsDialog=useRef(null),newGameDialog=useRef(null);
  const [gameVersion,setGameVersion]=useState(0);
  const [unfinishedGames,setUnfinishedGames]=useState({});
  function openSettings(){settingsDialog.current.showModal();settingsDialog.current.querySelector('h2')?.focus({preventScroll:true});}
  function openNewGame(){
    const quiz=current.current;
    const spot=readGame('spot',ledgerRef.current.epoch,countries);
    const world=readGame('aroundtheworld',ledgerRef.current.epoch,countries);
    setUnfinishedGames({
      quiz:quizStarted.current&&!quiz.completed&&Boolean(quiz.roundNumber>1||quiz.outcome||quiz.guess.trim()||quiz.attempts.wrong||quiz.attempts.hints),
      spot:Boolean(spot&&spotAnswered(spot)),
      aroundtheworld:Boolean(world&&(world.claimed.length||world.misses||world.result||world.guess)&&(world.queue.length||world.result))
    });
    if(!newGameDialog.current.open)newGameDialog.current.showModal();newGameDialog.current.querySelector('h2')?.focus({preventScroll:true});
  }
  useEffect(()=>{if(screen==='home'){if(settingsDialog.current?.open)settingsDialog.current.close();openNewGame();}else if(newGameDialog.current?.open)newGameDialog.current.close();},[screen]);
  // Invitations, leaving a room and rejected joins all return to the same
  // modal, rather than mounting a second copy of the entry form.
  useEffect(()=>{if(needsRoom)openNewGame();},[needsRoom,inviteCode]);
  useEffect(()=>{if(!friendsScreen||!friendsRoom.view)return;const actual=friendsRoom.view.kind==='world'?'worldfriends':'friends';if(route.split('/')[1]!==actual)navigate(gameRoute(actual),{replace:true});},[friendsScreen,friendsRoom.view?.kind,route]);
  const modalOpen=()=>routeRef.current!=='practice'||settingsDialog.current?.open||newGameDialog.current?.open;
  const shouldFocus=useRef(false);
  function selectNext(s){
    if(s.deck)return materialise(s.deck[s.visited.length+1],countries);
    return nextPracticeRound(countries,s.settings,s.stats,s.preferredMode??s.mode,[...s.visited,s.round.target.id],s.round.target.id,Math.random,Date.now(),activeClue(s));
  }
  function prepare(s){
    if(s.completed)return;
    const next=selectNext(s);
    nextRound.current={token:s.roundToken,round:next,ready:prepareRoundAssets(next,next?.clue??s.settings.clue)};
  }
  useEffect(()=>{
    if(screen==='practice'&&!session.completed&&!session.outcome&&!['adaptive','mistakes','confusions'].includes(settings.practice)&&settings.difficulty!=='similar')prepare(session);
  },[roundKey,mode,settings,completed,screen]);
  useEffect(()=>{
    if(screen!=='practice')return;
    quizStarted.current=true;persist(current.current);
    const s=current.current;
    if(s.outcome&&!s.completed&&!waitsForNext(s))advance(s);
    return ()=>{clearTimeout(timer.current);transitionGeneration.current++;advancing.current=null;};
  },[screen]);
  useEffect(()=>{
    if(shouldFocus.current&&!modalOpen()&&!completed)(mode==='type'?input.current:firstChoice.current)?.focus({preventScroll:true});
    shouldFocus.current=false;
  },[roundKey,mode,completed]);
  function setAnswerMode(next){
    const s=current.current;
    if(s.mode===next||s.outcome||s.settings.clue==='study'||s.settings.practice==='exam'||forcedChoice(activeClue(s))||s.deck||s.kind==='daily')return;
    clearTimeout(timer.current);dispatch({type:'MODE',mode:next});
  }
  function startSession(nextSettings=settings,requestedMode=current.current.preferredMode??current.current.mode,plan={},restored=null,interrupt=false){
    nextSettings=loadSettings(nextSettings,plan.kind??restored?.kind);
    transitionGeneration.current++;clearTimeout(timer.current);nextRound.current=null;advancing.current=null;
    const s=current.current;
    if(interrupt&&quizStarted.current)returnStack.current.push(serializeSession(s));
    quizStarted.current=true;
    if(s.kind==='daily'&&!s.completed)dailySlots.current[dailyKey(s.settings,s.mode)]=serializeSession(s);
    const nextMode=restored?.mode??plan.deck?.[0]?.mode??(forcedChoice(nextSettings.clue)?'choice':requestedMode);
    if(plan.kind==='daily'||restored?.kind==='daily')delete dailySlots.current[dailyKey(nextSettings,nextMode)];
    const round=restored?.round??materialise(plan.deck?.[0],countries)??nextPracticeRound(countries,nextSettings,s.stats,nextMode);
    const next=dispatch({type:'START',settings:nextSettings,mode:nextMode,round,roundToken:token(),plan,restored});
    if(restored?.outcome&&!restored.completed&&!waitsForNext(next))advance(next);
  }
  function storedDaily(skill,region=current.current.settings.region){
    const s=current.current,key=region+'/'+skill;
    if(s.kind==='daily'&&!s.completed&&dailyKey(s.settings,s.mode)===key)return s;
    const saved=dailySlots.current[key];
    return saved?.kind==='daily'&&!saved.completed?loadSession(countries,loadSettings(saved.settings,saved.kind),saved.mode,saved):null;
  }
  function dailyPractice(skill,saved=storedDaily(skill),region=current.current.settings.region){
    navigate('practice');
    if(saved===current.current){document.querySelector('.practice .answer-card')?.scrollIntoView({block:'nearest'});return;}
    if(saved){startSession(saved.settings,saved.mode,{},saved,true);return;}
    const [clue,answerMode]=skill.split('-');
    startSession({...current.current.settings,region,clue,practice:'adaptive',length:'10'},answerMode,{kind:'daily'},null,true);
  }
  function retry(){
    const s=current.current,deck=retryDeck(s,countries);
    if(deck.length)startSession({...s.settings,practice:'random'},deck[0].mode,{kind:'retry',deck},null,true);
  }
  function practiceTarget(ids,clue,answerMode,kind){
    const deck=targetedDeck(ids,countries,answerMode);
    if(!deck.length)return;
    navigate('practice');
    startSession({...current.current.settings,clue,region:'World',practice:kind==='pair'?'exam':'random',length:'all'},answerMode,{kind,deck},null,true);
  }
  function practicePair(a,b,clue='flag',answerMode=current.current.mode){practiceTarget([a,b],clue,forcedChoice(clue)?'choice':answerMode,'pair');}
  function practiceFocus(id,clue,mode){practiceTarget([id],clue,mode,'focus');}
  function shareChallenge(){
    const code=encodeChallenge(buildChallenge(current.current,countries));
    navigate('challenge/'+code);
  }
  function playChallenge(){
    if(!invitation)return;
    navigate('practice');
    startSession(invitation.settings,invitation.deck[0].mode,{kind:'challenge',deck:invitation.deck,opponentScore:invitation.score},null,true);
  }
  function leaveSession(){
    let previous;
    while(returnStack.current.length&&!previous){
      const saved=returnStack.current.pop();
      previous=loadSession(countries,loadSettings(saved.settings,saved.kind),saved.mode,saved);
    }
    if(previous)startSession(previous.settings,previous.mode,{},previous);
    else startSession({...current.current.settings,practice:'random',length:'all'});
  }
  function restart(){
    startSession(settings,session.preferredMode??mode,{kind:session.kind,deck:session.deck,opponentScore:session.opponentScore});
  }
  function startGame(game,next,worldRegion='World',spotDifficulty='all',spotAdaptive=true){
    if(['friends','worldfriends'].includes(game)){const kind=friendsRoom.view?.kind??friendsRoom.session?.kind;navigate(gameRoute(kind?kind==='world'?'worldfriends':'friends':game));return;}
    if(game==='quiz'){
      returnStack.current=[];startSession(next);navigate('practice');return;
    }
    if(game==='spot'){
      const previous=readGame('spot',ledgerRef.current.epoch,countries);
      const result=spotResult(previous);
      if(result)saveGameResult(ledgerRef.current.epoch,result,countries);
    }
     const state=game==='spot'?newSpot(countries,Math.random,spotDifficulty,spotAdaptive):{...newAroundTheWorld(countries,Math.random,worldRegion),mapStyle:readGame('aroundtheworld',ledgerRef.current.epoch,countries)?.mapStyle??'nasa'};
    writeGame(game,ledgerRef.current.epoch,state);
    setGameVersion(version=>version+1);navigate(gameRoute(game));
  }
  async function advance(s=current.current){
    if(!s.outcome||s.completed||advancing.current===s.roundToken)return;
    advancing.current=s.roundToken;
    const generation=transitionGeneration.current;
    let upcoming=nextRound.current?.token===s.roundToken?nextRound.current:null;
    if(!upcoming){const next=selectNext(s);upcoming={round:next,ready:prepareRoundAssets(next,next?.clue??s.settings.clue)};}
    await Promise.race([upcoming.ready,new Promise(resolve=>setTimeout(resolve,400))]);
    if(generation===transitionGeneration.current&&current.current.roundToken===s.roundToken){
      shouldFocus.current=true;
      dispatch({type:'ADVANCE',roundToken:s.roundToken,round:upcoming.round,nextToken:token()});
    }
    if(generation===transitionGeneration.current&&advancing.current===s.roundToken)advancing.current=null;
  }
  function studyNext(){
    const s=current.current;
    if(s.completed||s.settings.clue!=='study')return;
    const next=nextRound.current?.token===s.roundToken?nextRound.current.round:selectNext(s);
    dispatch({type:'STUDY_NEXT',roundToken:s.roundToken,round:next,nextToken:token()});
  }
  function finish(result,value,confusedId){
    const s=current.current;
    if(s.outcome||s.completed||s.settings.clue==='study')return;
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
    if(mode!=='choice'||completed||locate||study)return;
    function onKey(event){
      if(event.defaultPrevented||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||modalOpen())return;
      if(event.target instanceof HTMLElement&&(event.target.isContentEditable||event.target.closest('input,textarea,select')))return;
      const index=['a','b','c','d'].indexOf(event.key.toLowerCase()),s=current.current;
      if(index<0||s.outcome||s.completed)return;
      event.preventDefault();submit(s.round.choices[index].name);
    }
    window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);
  },[mode,completed,locate,study]);
  const msg = feedback==='correct'?'Correct!':feedback==='incorrect'?'Incorrect. Try again.':feedback==='empty'?'Enter a country name.':feedback==='revealed'?'The answer is '+round.target.name+'.':'';
  const blocked=!!outcome&&!completed;
  const mapFeedback=locate&&!exam&&blocked&&outcome!=='skip';
  const activeSkill=skillKey({...settings,clue},mode);
  const dailyCount=(skill,region)=>storedDaily(skill,region)?.visited.length??null;
  const latestDaily=Object.values(dailySlots.current).at(-1);
  const homeDaily=storedDaily(activeSkill)??(latestDaily?.kind==='daily'?loadSession(countries,loadSettings(latestDaily.settings,latestDaily.kind),latestDaily.mode,latestDaily):null);
  const savedCount=homeDaily?.visited.length??null;
  const comparisonReady=!locate&&!exam&&waitsForNext(session)&&attempts.confusions.length>0;
  useEffect(()=>{
    if(screen==='practice'&&completed){const record=quizResult(session);if(record&&!saveGameResult(ledgerRef.current.epoch,record,countries))setStorageError(true);}
  },[completed,roundKey,screen]);
  return <NavigationContext.Provider value={{navigate,screen,route,activeGame,viewMemory,scrollPositions,hasGame:!!activeGame,exam:activeGame==='practice'&&exam&&!completed}}>
    {screen==='home'&&<main className="game-landing" aria-label="Game selection"/>}
    {screen==='practice'&&<main className="practice">
      <section className="intro" aria-labelledby="prompt">
        <MainNavigation/>
        <div className="round-bar">
          <div className="round" aria-live="polite" aria-atomic="true"><span aria-hidden="true"/><span>Round {String(roundNumber).padStart(2,'0')}</span></div>
          <span className="country-count"><Icon name="globe" size={18}/>{pool.length} countries</span>
        </div>
        <div className="practice-heading"><h1 id="prompt">{completed?'Practice complete':study?round.target.name:locate?'Find it on the map':reverse?'Select the flag':'Quiz'}{(completed||study||locate||reverse)&&<span>.</span>}</h1>
          {!completed&&<div className="quick-practice">
            {!study&&!exam&&session.kind!=='daily'&&<button onClick={()=>dailyPractice(activeSkill,homeDaily)}>{savedCount===null?'Daily practice · 10 countries':'Continue daily practice · '+savedCount+'/10'}</button>}
            {!study&&!exam&&!['pair','focus'].includes(session.kind)&&<button onClick={shareChallenge}>Challenge someone</button>}
            {session.kind&&<button onClick={leaveSession}>{session.kind==='daily'?'Pause daily practice':'Leave '+session.kind}</button>}
          </div>}
        </div>
        {(settings.region!=='World'||settings.clue!=='both'||settings.practice!=='random'||finite)&&<p className="practice-context">{session.kind==='retry'?'Exact retry · ':session.kind==='challenge'?'Challenge · ':session.kind==='daily'?'Daily · ':''}{settings.region} · {settings.clue==='both'?'Flag + map':clueNames[settings.clue]}{settings.practice==='random'?'':' · '+practiceNames[settings.practice]}{finite?' · '+visited.length+'/'+limit+' completed':''}{settings.practice==='adaptive'?' · '+dueCount+' due / '+newCount+' new':''}</p>}
      </section>
      {storageError&&<p role="alert" className="storage-warning">Progress could not be saved on this device. Export your progress before closing the app.</p>}
      {completed?<Completion session={session} epoch={ledgerRef.current.epoch} limit={limit} onRetry={retry} onShare={shareChallenge} onRestart={restart} onLeave={leaveSession} onPair={practicePair}/>:<>
      <div className={'clues clues-'+(study?'both':clue)} key={roundKey+'-'+round.target.id}>
        {['both','flag','study'].includes(clue)&&<figure className="clue flag-clue">
          <Flag country={round.target}/>
        </figure>}
        {['both','map','study'].includes(clue)&&<figure className="clue">
          <SatelliteMap country={round.target}/>
        </figure>}
        {locate&&<div className="locate-clue"><h2>{round.target.name}</h2>
          <RegionalMap target={round.target} selectedId={attempts.confusions.at(-1)} reveal={mapFeedback} locked={blocked}
            onPick={c=>finish(c.id===round.target.id?'correct':'wrong',c.name,c.id===round.target.id?undefined:c.id)}/>
        </div>}
        {reverse&&<div className="reverse-prompt">{round.target.name}</div>}
      </div>
      {study?<section className="study-actions"><button className="submit" onClick={studyNext}>Next country <Icon name="next" size={18}/></button></section>:<section className="answer-card" aria-label="Answer">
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
        {comparisonReady&&<ClueComparison clue={clue} target={round.target} otherIds={attempts.confusions} onPair={(a,b,c)=>practicePair(a,b,c,mode)}/>}
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">{msg}</span>
      </section>}</>}
      {canShowFacts&&lastCorrect&&(completed||lastCorrect.id!==round.target.id||outcome==='correct')&&<Suspense fallback={null}><FlagFacts countryId={lastCorrect.id} index={lastCorrect.index} onNext={anotherFact}/></Suspense>}
    </main>}
    <Settings newGame required={screen==='home'||needsRoom} room={friendsRoom} inviteCode={inviteCode} dialog={newGameDialog} settings={settings} initialGame={gameForRoute(activeGame)} initialWorldRegion={readGame('aroundtheworld',ledgerRef.current.epoch,countries)?.region??'World'} unfinishedGames={unfinishedGames} onApply={startGame}/>
    <Settings dialog={settingsDialog} settings={settings} stats={stats} epoch={ledgerRef.current.epoch} onImport={(next,records)=>replaceProgress(next,false,records)} theme={theme} onTheme={setTheme} showFacts={showFacts} onShowFacts={setShowFacts} onReset={()=>replaceProgress(emptyStats(),true)} examActive={activeGame==='practice'&&exam&&!completed}/>
    {screen!=='practice'&&screen!=='home'&&<Suspense fallback={<main className="secondary-screen" role="status">Loading…</main>}>
      {screen==='challenge'?<Challenge key={challengeCode} code={challengeCode} challenge={invitation} onStart={playChallenge} onClose={()=>navigate('return-game')}/>:screen==='progress'?<Statistics activeSkill={activeSkill} onPair={practicePair} dailyCount={dailyCount} onDaily={(skill,region)=>dailyPractice(skill,storedDaily(skill,region),region)} epoch={ledgerRef.current.epoch} stats={stats} settings={settings} mode={mode} onClose={()=>navigate('return-game')} navigate={navigate}/>:screen==='games'?<Games key={gameVersion} kind={route.split('/')[1]} room={friendsRoom} epoch={ledgerRef.current.epoch} navigate={navigate} onClose={()=>navigate('return-game')}/>:<Explorer onFocus={practiceFocus} stats={stats} settings={settings} mode={session.preferredMode??mode} countryId={route.split('/')[1]} onClose={()=>navigate('return-game')} navigate={navigate}/>}
    </Suspense>}
  </NavigationContext.Provider>;
}
createRoot(document.getElementById('root')).render(<App/>);
