import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Offline} from './Offline';
import {ProgressBackup} from './ProgressBackup';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {worldRegions,aroundTitle,aroundPool,spotDifficulties,spotPool} from '../engine/games';
import {RegionIcon} from './RegionIcon';
import {SettingField} from './SettingField';
import {RoomEntryFields,useRoomEntry} from './RoomEntry';
import {regions,clueNames,practiceNames,defaultSettings} from '../learning';
const helpTopics=[
  ['keyboard','Type answer','Enter the country name. Press Enter to check it. Reveal letter gives a spelling hint.'],
  ['grid','Multiple choice','Choose one of four answers, or press A–D.'],
  ['locate','Map controls','Select the named country, or zoom with the controls, pinch or Ctrl/⌘ + scroll.'],
  ['next','Keep practising','Try again, skip or reveal the answer. Correct answers usually advance automatically.'],
  ['target','Practice modes','Use Adaptive for reviews, Study to explore without scoring, or Exam for a single attempt per country.'],
  ['game','Daily & challenges','Practise ten countries, pause and resume, or share a ten-country challenge.'],
  ['compare','Other games','Use A–B in Similar flags or A–D in Around the world. Enter continues after a reviewed answer.'],
];
function HelpContent() {
  return <div className="settings-help-content">
    <p className="help-intro">Identify countries by their flags or locations.</p>
    <div className="help-topic-grid">
      {helpTopics.map(([icon,title,description])=><section className="help-topic" key={title}>
        <Icon name={icon} size={23}/><div><h3>{title}</h3><p>{description}</p></div>
      </section>)}
    </div>
    <div className="help-resources">
      <details className="help-reference"><summary><span>Accepted country names (195)</span><Icon name="chevronDown" size={18}/></summary>
        <p>193 UN members, Palestine and Vatican City. These are the exact spellings used by the app; spelling preferences are under New game → Difficulty.</p>
        <ul className="country-list">{countries.map(c=><li key={c.id}>{c.name}</li>)}</ul>
      </details>
      <details className="help-reference"><summary><span>Sources and credits</span><Icon name="chevronDown" size={18}/></summary>
        <p>Satellite imagery: NASA Blue Marble. Boundaries: Natural Earth. Flags: Flagcdn. Country data: <a href="https://github.com/mledoze/countries" target="_blank" rel="noreferrer">Countries</a> (ODbL).</p>
      </details>
    </div>
  </div>;
}
const clueDetails={
  both:['flagMap','Identify countries using both clues'],
  flag:['flag','Recognise the national flag'],
  map:['map','Identify the highlighted country'],
  reverse:['grid','Choose the matching flag'],
  locate:['locate','Find a country within its region'],
  study:['book','Explore without answering'],
};
const practiceDetails={
  random:'Practise countries in random order',
  adaptive:'Prioritise countries due for review and countries you have not practised',
  complete:'Visit each country once',
  mistakes:'Revisit missed or assisted answers',
  exam:'One attempt; results at the end',
  confusions:'Revisit countries you have confused with one another',
};

const gameTabs=[['quiz','flag','Quiz'],['aroundtheworld','globe','Around the world'],['spot','compare','Similar flags'],...(import.meta.env.VITE_MULTIPLAYER_URL?[['friends','flagFriends','Quiz with Friends'],['worldfriends','worldFriends','Around the World with Friends']]:[])];
const gameDescriptions={
  aroundtheworld:'Identify all 195 countries to complete the map.',
  spot:'Identify the correct flag from similar designs. Play for as long as you like.',
};

const settingsTabs=[
  ['question','Question style','flag'],
  ['region','Region','globe'],
  ['session','Practice mode','game'],
  ['answers','Difficulty','target'],
  ['appearance','Preferences','sliders'],
  ['help','How to play','help'],
];
// Short settings labels are contextual; retain the full names in the quiz,
 // help, progress summaries and shared challenge descriptions.
const questionLabels={both:'Flag and map',flag:'Flag only',map:'Map only',reverse:'Choose flag',locate:'Find on map',study:'Study'};
const practiceLabels={random:'Random',adaptive:'Adaptive',complete:'Every country',mistakes:'Review mistakes',exam:'Exam',confusions:'Confused countries'};
const practiceIcons={random:'shuffle',adaptive:'target',complete:'list',mistakes:'repeat',exam:'exam',confusions:'compare'};
const optionIcons={difficulty:{random:'shuffle',similar:'target'},spelling:{exact:'letters',flexible:'keyboard'}};

export function Settings({dialog,settings,stats,epoch,onImport,onApply,theme,onTheme,showFacts,onShowFacts,onReset,examActive,newGame=false,initialGame='quiz',initialWorldRegion='World',unfinishedGames={},required=false,room,inviteCode}){
  const locked=false;
  const prefix=newGame?'new-game':'settings';
  const [game,setGame]=useState(initialGame);
  const roomEntry=useRoomEntry(room,inviteCode);
  const [worldRegion,setWorldRegion]=useState(initialWorldRegion);
  const [spotDifficulty,setSpotDifficulty]=useState('all');
  const [spotAdaptive,setSpotAdaptive]=useState(true);
  const [verticalGameTabs,setVerticalGameTabs]=useState(()=>window.matchMedia('(min-width:768px)').matches);
  useEffect(()=>{
    if(!newGame)return;
    const media=window.matchMedia('(min-width:768px)');
    const update=()=>setVerticalGameTabs(media.matches);
    update();media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[newGame]);
  const tabs=newGame?settingsTabs.slice(0,4):settingsTabs.slice(4).filter(([id])=>!examActive||id!=='help');
  const [draft,setDraft]=useState(settings);
  const [view,setView]=useState(newGame?'question':'appearance');
  const [confirmReset,setConfirmReset]=useState(false);
  const [backupVersion,setBackupVersion]=useState(0);
  const [resetError,setResetError]=useState(false);
  const [pointerFocus,setPointerFocus]=useState(false);
  const formRef=useRef(null);
  const previousHeight=useRef(null);
  const heightAnimation=useRef(null);

  // Capture the currently displayed height before changing panels. Animate
  // only the form's height, so the header stays anchored and the body scrolls
  // naturally when content is taller than the available viewport.
  function captureHeight(){
    const form=formRef.current;
    if(!dialog.current?.open||!form||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    previousHeight.current=form.getBoundingClientRect().height;
    heightAnimation.current?.cancel();
    heightAnimation.current=null;
  }
  function selectView(next){
    if(next===view)return;
    captureHeight();setView(next);
  }
  function selectReset(next){
    if(next===confirmReset)return;
    captureHeight();setConfirmReset(next);
  }
  useLayoutEffect(()=>{
    const from=previousHeight.current;
    previousHeight.current=null;
    const form=formRef.current;
    if(from===null||!form||!dialog.current?.open||window.matchMedia('(prefers-reduced-motion: reduce)').matches||!form.animate)return;
    const to=form.getBoundingClientRect().height;
    if(Math.abs(from-to)>1)heightAnimation.current=form.animate([{height:from+'px'},{height:to+'px'}],{duration:150,easing:'ease-out'});
  },[view,confirmReset,game]);
  useEffect(()=>setDraft(settings),[settings]);
  useEffect(()=>{if(!newGame&&examActive&&view==='help')setView('appearance');},[examActive,view,newGame]);
  useEffect(()=>{if(newGame)setGame(initialGame);},[initialGame,newGame]);
  useEffect(()=>{if(newGame)setWorldRegion(initialWorldRegion);},[initialWorldRegion,newGame]);
  function resetDialog(){heightAnimation.current?.cancel();heightAnimation.current=null;previousHeight.current=null;setDraft(settings);if(newGame){roomEntry.reset();setGame(initialGame);setWorldRegion(initialWorldRegion);setSpotDifficulty('all');setSpotAdaptive(true);setView('question');}setConfirmReset(false);setResetError(false);setPointerFocus(false);setBackupVersion(n=>n+1);}
  const changed=newGame&&(game!==initialGame||worldRegion!==initialWorldRegion||Object.keys(defaultSettings).some(key=>draft[key]!==settings[key]));
  const pending={question:draft.clue!==settings.clue,region:draft.region!==settings.region,session:['practice','length'].some(key=>draft[key]!==settings[key]),answers:['difficulty','spelling'].some(key=>draft[key]!==settings[key])};
  function resetQuiz(){if(onReset()){setView('appearance');close();}else setResetError(true);}
  const change=(key,value)=>setDraft(previous=>{
    const next={...previous,[key]:value};
    if(next.clue==='study'&&!['random','complete'].includes(next.practice))next.practice='random';
    // A length belongs to an exam only; daily practice has its own internal limit.
    if(next.practice!=='exam'||previous.practice!=='exam')next.length='all';
    return next;
  });
  const mapLocation=draft.clue==='locate';
  const noGuess=draft.clue==='study';

  function field(key,label,options,{disabled=false,hideLabel=false}={}){
    const name=label;
    const detail=key==='clue'?(['locate','study'].includes(draft[key])?clueDetails[draft[key]]?.[1]:null):key==='practice'?(['adaptive','mistakes','exam','confusions'].includes(draft[key])?practiceDetails[draft[key]]:null):key==='difficulty'?(draft.difficulty==='similar'?'Alternatives have similar flags or nearby locations':'Alternatives are chosen from the region'):key==='spelling'?(draft.spelling==='exact'?'Use the exact spelling of the country name':'Case and accents do not matter'):null;
    return <SettingField prefix={prefix} fieldKey={key} label={name} options={options} value={draft[key]} onChange={change} disabled={disabled||locked} hideLabel={hideLabel} detail={detail} iconFor={value=>key==='clue'?clueDetails[value][0]:key==='practice'?practiceIcons[value]:optionIcons[key]?.[value]} numberFor={key==='length'?value=>value==='all'?'∞':value:undefined}/>;
  }
  function close(){dialog.current.close();}
  function selectGame(next){
    if(next===game)return;
    captureHeight();roomEntry.setEditing(false);setGame(next);
  }
  function navigateGameTabs(event,index){
    const moves=verticalGameTabs?{ArrowUp:-1,ArrowDown:1}:{ArrowLeft:-1,ArrowRight:1};
    const next=event.key==='Home'?0:event.key==='End'?gameTabs.length-1:event.key in moves?(index+moves[event.key]+gameTabs.length)%gameTabs.length:null;
    if(next===null)return;
    event.preventDefault();
    selectGame(gameTabs[next][0]);
    event.currentTarget.parentElement.children[next].focus();
  }
  function navigateTabs(event,index){
    const moves={ArrowLeft:-1,ArrowRight:1,Home:-index,End:tabs.length-1-index};
    if(!(event.key in moves))return;
    event.preventDefault();
    const next=(index+moves[event.key]+tabs.length)%tabs.length;
    selectView(tabs[next][0]);
    event.currentTarget.parentElement.children[next].focus();
  }
  const configuration=<>
      <nav className="settings-nav" style={{'--tab-count':tabs.length}} role="tablist" aria-label={newGame?'Quiz categories':'Settings categories'} hidden={confirmReset}>
        {tabs.map(([id,label,icon],index)=><button type="button" key={id} role="tab" id={prefix+'-tab-'+id} aria-selected={view===id} data-pending={!!pending[id]} aria-description={pending[id]?'Unapplied changes':undefined} aria-controls={prefix+'-panel-'+id} tabIndex={view===id?0:-1} onKeyDown={event=>navigateTabs(event,index)} onClick={event=>{if(event.detail>0)setPointerFocus(true);selectView(id);}}><Icon name={icon} size={21}/><span>{label}</span></button>)}
      </nav>
      <div className="settings-body" key={confirmReset?'reset':view}>
        {confirmReset?<section className="settings-reset-confirm" aria-labelledby="reset-title">
          <div className="settings-reset-warning"><Icon name="info" size={28}/><h3 id="reset-title">Start from scratch?</h3></div>
          <p>This permanently clears all learning progress, scores, history, unfinished quizzes, daily practice, flag fact history and settings on this device. Other open tabs will also start fresh.</p>
          <p>Your appearance and feedback preferences will return to their defaults. This cannot be undone unless you have exported a progress backup.</p>
          {resetError&&<p role="alert">Could not reset saved data. Please try again.</p>}
        </section>:<section role="tabpanel" id={prefix+'-panel-'+view} aria-labelledby={prefix+'-tab-'+view} className={'settings-panel settings-'+view}>
          {view==='question'&&field('clue','Question type',Object.keys(clueNames).map(id=>[id,questionLabels[id]]),{hideLabel:true})}
          {view==='region'&&field('region','Region',['World',...Object.keys(regions)].map(region=>[region,region,region==='World'?countries.length:regions[region].split(' ').length]),{hideLabel:true})}
          {view==='session'&&<>
            {field('practice','Practice mode',Object.keys(practiceNames).filter(id=>!noGuess||['random','complete'].includes(id)).map(id=>[id,practiceLabels[id]]),{hideLabel:true})}
            {draft.practice==='exam'&&field('length','Exam length',[['all','All'],['10','10 countries'],['20','20 countries'],['50','50 countries']])}
          </>}
          {view==='answers'&&<>
            {field('spelling','Spelling',[['exact','Exact'],['flexible','Flexible']],{disabled:noGuess||mapLocation||draft.clue==='reverse'})}
            {field('difficulty','Multiple choice',[['random','Random'],['similar','Challenging']],{disabled:noGuess||mapLocation})}
          </>}
          {view==='help'&&!examActive&&<HelpContent/>}
          {view==='appearance'&&<>
            <div className="setting-field setting-theme">
              <span className="setting-label" id="setting-label-theme">Theme</span>
              <div className="theme-bank" role="group" aria-labelledby="setting-label-theme">
                {['light','dark','system'].map(value=><button type="button" key={value} className="theme-option" aria-pressed={theme===value} onClick={()=>onTheme(value)}><Icon name={value==='light'?'sun':value==='dark'?'moon':'monitor'} size={27}/><span>{value==='light'?'Light':value==='dark'?'Dark':'System'}</span></button>)}
              </div>
            </div>
            <div className="setting-field setting-facts">
              <span className="setting-label">Flag facts</span>
              <label className="settings-facts-toggle"><Icon name="book" size={25}/><span>Show after correct answers</span><input type="checkbox" aria-label="Flag facts" checked={showFacts} onChange={event=>onShowFacts(event.target.checked)}/><span className="settings-switch" aria-hidden="true"/></label>
            </div>
            <div className="preferences-data">
              <Offline/>
              <section className="preferences-reset">
                <div><h3>Data and progress</h3><p>Back up learning history and completed game results, or clear all data and restore defaults.</p></div>
                <ProgressBackup key={backupVersion} stats={stats} epoch={epoch} onImport={onImport}/>
                <button type="button" className="settings-reset" onClick={()=>selectReset(true)}>Reset all data</button>
              </section>
            </div>
          </>}
        </section>}
      </div>
  </>;
  return <dialog ref={dialog} className="settings-dialog" data-kind={newGame?'new-game':'settings'} data-required={required} data-game={newGame?game:undefined} data-view={view} data-confirm={confirmReset} data-pointer-focus={pointerFocus} onPointerDownCapture={()=>setPointerFocus(true)} onKeyDownCapture={event=>{if(['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)&&!event.metaKey&&!event.ctrlKey&&!event.altKey)setPointerFocus(false);}} aria-label={newGame?'New game':'Settings'} onClose={resetDialog} onCancel={event=>{if(newGame&&['friends','worldfriends'].includes(game)&&roomEntry.editing){event.preventDefault();roomEntry.setEditing(false);return;}if(required||changed||confirmReset)event.preventDefault();}} onClick={event=>{if(!required&&event.target===dialog.current&&!changed&&!confirmReset)close();}}>
    <form ref={formRef} className="settings-form" onSubmit={event=>{event.preventDefault();if(confirmReset)return;if(newGame){
      if(['friends','worldfriends'].includes(game)&&!room.session){
        if(roomEntry.disabled||roomEntry.editing)return;
        room.enter(roomEntry.name,roomEntry.joining?roomEntry.code:'',roomEntry.avatar,game==='worldfriends'?'world':'quiz',worldRegion);
      }
      onApply(game,draft,worldRegion,spotDifficulty,spotAdaptive);
    }close();}}>
      <header className="settings-header">
        <h2 id={prefix+'-title'} tabIndex={-1} autoFocus>{newGame?'New game':'Settings'}</h2>
        {!required&&<button type="button" className="icon-button" aria-label={newGame?'Close new game':'Close settings'} onClick={close}><Icon name="close"/></button>}
      </header>
      <div className={newGame?'new-game-content':'settings-content'}>
      {newGame&&<>
      <nav className="settings-nav game-mode-picker" style={{'--game-count':gameTabs.length}} role="tablist" aria-label="Game mode" aria-orientation={verticalGameTabs?'vertical':'horizontal'}>
        {gameTabs.map(([id,icon,label],index)=><button type="button" key={id} role="tab" id={'game-mode-tab-'+id} aria-selected={game===id} aria-controls={'game-mode-panel-'+id} tabIndex={game===id?0:-1} onKeyDown={event=>navigateGameTabs(event,index)} onClick={event=>{if(event.detail>0)setPointerFocus(true);selectGame(id);}}><Icon name={icon} size={21}/><span>{label}</span></button>)}
      </nav>
      {gameTabs.map(([id])=><section key={id} className="game-configuration" role="tabpanel" id={'game-mode-panel-'+id} aria-labelledby={'game-mode-tab-'+id} hidden={game!==id}>
        {game===id&&(id==='quiz'?<div className="quiz-configuration">{configuration}</div>:['friends','worldfriends'].includes(id)?room.session?<div className="world-region-configuration"><p className="game-mode-description">You already have a room. Return to it to continue playing with your friends.</p></div>:<RoomEntryFields room={room} entry={roomEntry} region={id==='worldfriends'?worldRegion:undefined} onRegionChange={setWorldRegion}/>:id==='aroundtheworld'?<div className="world-region-configuration"><div className="setting-field setting-region"><span id="world-region-label" className="sr-only">Around the world region</span><div className="setting-bank" role="radiogroup" aria-labelledby="world-region-label">{worldRegions.map(region=><label key={region} className="setting-option" data-value={region}><input type="radio" name="world-region" aria-label={aroundTitle(region)} checked={worldRegion===region} onChange={()=>setWorldRegion(region)}/><span className="setting-option-body"><RegionIcon region={region}/><span className="setting-option-copy">{aroundTitle(region)}<small>{aroundPool(countries,region).length} countries</small></span></span></label>)}</div></div><p id="new-game-mode-description" className="game-mode-description">{worldRegion==='World'?gameDescriptions.aroundtheworld:'Identify all '+aroundPool(countries,worldRegion).length+' countries to complete the map.'}</p></div>:<div className="world-region-configuration"><div className="setting-field"><span id="spot-difficulty-label">Similarity</span><div className="setting-bank" role="radiogroup" aria-labelledby="spot-difficulty-label">{spotDifficulties.map(([id,label])=><label key={id} className="setting-option"><input type="radio" name="spot-difficulty" aria-label={label} checked={spotDifficulty===id} onChange={()=>setSpotDifficulty(id)}/><span className="setting-option-body"><Icon name="compare" size={24}/><span className="setting-option-copy">{label}<small>{spotPool(id).length} pairs</small></span></span></label>)}</div></div><SettingField prefix="spot" fieldKey="practice-style" label="Practice mode" options={[[ 'normal','Normal'],['repeat','Repeat difficult pairs']]} value={spotAdaptive?'repeat':'normal'} onChange={(_,value)=>setSpotAdaptive(value==='repeat')} iconFor={value=>value==='repeat'?'repeat':'shuffle'}/><p id="new-game-mode-description" className="game-mode-description">Endless practice. {gameDescriptions.spot}</p></div>)}
      </section>)}
      </>}
      {!newGame&&configuration}
      </div>
      <footer className="settings-footer">
        {confirmReset?<><p className="settings-note">This removes all saved app data.</p><div className="settings-footer-actions">
          <button type="button" className="hint-button" onClick={()=>{selectReset(false);setResetError(false);}}>Cancel reset</button>
          <button type="button" className="settings-confirm-reset" onClick={resetQuiz}>Confirm reset all data</button>
        </div></>:<>
        {newGame&&unfinishedGames[game]&&<p className="settings-note">Starting replaces your unfinished {game==='quiz'?'quiz':'game'}.</p>}
        <div className="settings-footer-actions">
          {!newGame&&!required&&<button type="button" className="hint-button" onClick={close}>Close</button>}
          {newGame&&(['friends','worldfriends'].includes(game)&&!room.session&&roomEntry.editing?<button key="avatar-done" type="button" className="submit" onClick={event=>{event.preventDefault();roomEntry.setEditing(false);}}>Done</button>:<button key="game-submit" type="submit" className="submit" disabled={['friends','worldfriends'].includes(game)&&!room.session&&roomEntry.disabled}>{['friends','worldfriends'].includes(game)?(room.session?'Return to room':roomEntry.joining?'Join room':'Create room'):'Start game'}</button>)}
        </div></>}
      </footer>
    </form>
  </dialog>;
}
