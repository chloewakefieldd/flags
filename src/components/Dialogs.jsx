import React, {useEffect,useState} from 'react';
import {Offline} from './Offline';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {regions,clueNames,practiceNames,defaultSettings} from '../learning';
export function Help({dialog}) {
  return <dialog ref={dialog} aria-labelledby="help-title" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
    <div className="help-body">
      <div className="help-title"><h2 id="help-title">How to play</h2><button className="icon-button" aria-label="Close help" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      <p>Identify the country from the national flag, the amber highlight on the satellite map, or both depending on your practice settings. Use the map controls, pinch on a touchscreen, or hold Ctrl or Command while scrolling over the map to take a closer look.</p>
      <h3>Type answer</h3><p>Enter the English country name and press Enter. By default, capitals, spaces, accents, hyphens and apostrophes all count. You can optionally relax case and accents in Practice settings.</p>
      <h3>Multiple choice</h3><p>Pick one of four names, or press A, B, C or D on a keyboard. You can switch modes at any time during a round.</p>
      <p>In Type answer mode, use <strong>Reveal letter</strong> for a spelling hint. Each press uncovers the next letter.</p>
      <p>Mixed clues alternates flag, outline, map and select-the-flag questions and prioritises weaker skills. Progressive learning starts each country with supported recognition, advances through typed recall and independent clues, then regional and world map location. Due reviews remain a priority. Study shows the flag, map and country name without a guess or score. Country outline uses a simplified silhouette; Select the flag displays a country name with four flag alternatives. Confused countries prioritises countries you have mistaken for one another. Set a session length to practise a fixed number of distinct countries.</p>
      <p>A correct answer moves you to a new country. After a miss, keep trying, skip, or reveal the answer. Practice settings also offers regional, adaptive and all-countries-once sessions.</p>
      <p>In Find it on the map, select the named country on the regional map. Find it on the world map removes the regional hint; incorrect answers show the approximate distance between country reference points. Small locations have markers. Zoom in and scroll the map for a closer view. Your selection and the correct country appear after each practice answer.</p>
      <p>Daily practice saves your place when paused. At the end of a session you can retry just its missed or assisted countries. Challenge someone shares a ten-country quiz with one attempt per country. The invitation shows a score when ten completed questions are available.</p>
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
const clueDetails={
  both:['flagMap','Recognise a flag and its location'],
  flag:['flag','Recognise the national flag'],
  map:['map','Identify the highlighted country'],
  outline:['outline','Recognise the country’s shape'],
  reverse:['grid','Choose the matching flag'],
  locate:['locate','Find a country within its region'],
  worldlocate:['globe','Find a country without a regional hint'],
  mixed:['shuffle','Alternate between different clues'],
  progressive:['stats','Build skills in stages'],
  study:['book','Explore without answering'],
};
const practiceDetails={
  random:'A varied selection from your region',
  adaptive:'Due reviews and new countries first',
  complete:'Visit each country once',
  mistakes:'Revisit missed or assisted answers',
  exam:'One attempt; results at the end',
  confusions:'Practise countries you mix up',
};

export function Settings({dialog,settings,onApply,theme,onTheme,showFacts,onShowFacts,onReset,locked}){
  const [draft,setDraft]=useState(settings);
  const [view,setView]=useState('quiz');
  const [expanded,setExpanded]=useState({});
  const [confirmReset,setConfirmReset]=useState(false);
  const [resetError,setResetError]=useState(false);
  const [answerOptions,setAnswerOptions]=useState(false);
  useEffect(()=>setDraft(settings),[settings]);
  function resetDialog(){setDraft(settings);setView('quiz');setExpanded({});setConfirmReset(false);setResetError(false);setAnswerOptions(false);}
  const changed=Object.keys(defaultSettings).some(key=>draft[key]!==settings[key]);
  function resetQuiz(){
    if(onReset()){close();}else setResetError(true);
  }
  const change=(key,value)=>setDraft(previous=>({...previous,[key]:value,...(key==='clue'&&value==='study'&&!['random','complete'].includes(previous.practice)?{practice:'random'}:{})}));
  const mapLocation=['locate','worldlocate'].includes(draft.clue);
  const noGuess=draft.clue==='study';
  function field(key,label,options,{bank=true,descriptive=false,disabled=false}={}){
    const name=key==='spelling'?'Typed answer spelling':label;
    const common=key==='clue'?['both','flag','map','outline']:key==='practice'?['random','adaptive','complete']:null;
    const showAll=!common||expanded[key]||!common.includes(draft[key]);
    const visibleOptions=showAll?options:options.filter(([value])=>common.includes(value));
    const detail=key==='clue'?clueDetails[draft[key]]?.[1]:key==='practice'?practiceDetails[draft[key]]:key==='difficulty'?(draft.difficulty==='similar'?'Alternatives have similar flags or nearby locations':'Alternatives are chosen from the region'):null;
    const extraCount=common?options.filter(([value])=>!common.includes(value)).length:0;
    return <div className={'setting-field setting-'+key} data-disabled={disabled||locked}>
      <span id={'setting-label-'+key} className="setting-label">{label}</span>
      <select className={bank?'setting-compact':undefined} aria-label={name} disabled={locked||disabled} value={draft[key]} onChange={event=>change(key,event.target.value)}>
        {options.map(([value,text])=><option key={value} value={value}>{text}</option>)}
      </select>
      {bank&&<div className={'setting-bank'+(descriptive?' descriptive-bank':' segment-bank')+(showAll?' is-expanded':'')} role="radiogroup" aria-labelledby={'setting-label-'+key}>
        {visibleOptions.map(([value,text])=><label key={value} className="setting-option">
          <input type="radio" name={'setting-'+key} value={value} aria-label={text} checked={draft[key]===value} disabled={locked||disabled} onChange={()=>change(key,value)}/>
          <span className="setting-option-body">
            {key==='clue'&&<Icon name={clueDetails[value][0]} size={18}/>}
            <span className="setting-option-copy"><strong>{text}</strong></span>
            {descriptive&&<span className="setting-option-check"><Icon name="check" size={15}/></span>}
          </span>
        </label>)}
      </div>}
      {detail&&<p className="setting-description">{detail}.</p>}
      {extraCount>0&&common.includes(draft[key])&&<button type="button" className="settings-more" aria-expanded={showAll} onClick={()=>setExpanded(previous=>({...previous,[key]:!showAll}))}>{showAll?'Show fewer':'Show '+extraCount+' more'} {key==='clue'?'question types':'practice modes'} <Icon name="chevronDown" size={16}/></button>}
    </div>;
  }
  function close(){dialog.current.close();}
  return <dialog ref={dialog} className="settings-dialog" aria-label="Practice settings" onClose={resetDialog} onClick={event=>{if(event.target===dialog.current)close();}}>
    <form className="settings-form" onSubmit={event=>{event.preventDefault();if(confirmReset)return;if(!locked&&changed)onApply(draft);close();}}>
      <header className="settings-header">
        <h2 id="settings-title">Settings</h2>
        <button type="button" className="icon-button" aria-label="Close practice settings" onClick={close}><Icon name="close"/></button>
      </header>
      <nav className="settings-nav" aria-label="Settings categories" hidden={confirmReset}>
        <button type="button" aria-pressed={view==='quiz'} onClick={()=>setView('quiz')}><Icon name="game" size={18}/>Quiz</button>
        <button type="button" aria-pressed={view==='preferences'} onClick={()=>setView('preferences')}><Icon name="sliders" size={18}/>Preferences</button>
      </nav>
      <div className="settings-body" key={confirmReset?'reset':view}>
        {confirmReset?<section className="settings-reset-confirm" aria-labelledby="reset-title">
          <h3 id="reset-title">Start from scratch?</h3>
          <p>This permanently clears all learning progress, scores, history, unfinished quizzes, daily practice, flag fact history and settings on this device. Other open tabs will also start fresh.</p>
          <p>Your appearance and feedback preferences will return to their defaults. This cannot be undone unless you have exported a progress backup.</p>
          {resetError&&<p role="alert">Could not reset saved data. Please try again.</p>}
        </section>:view==='quiz'?<div className="settings-primary">
          <section className="settings-section settings-questions" aria-label="Question settings">
            {field('clue','Question type',Object.entries(clueNames),{descriptive:true})}
          </section>
          <section className="settings-section settings-practice" aria-label="Practice settings group">
            {field('practice','Practice mode',Object.entries(practiceNames).filter(([id])=>!noGuess||['random','complete'].includes(id)),{descriptive:true})}
          </section>
          <section className="settings-pair settings-scope" aria-label="Session scope">
            {field('region','Region',['World',...Object.keys(regions)].map(region=>[region,region+' ('+(region==='World'?countries.length:regions[region].split(' ').length)+')']),{bank:false})}
            {field('length','Session length (countries)',[['all','All'],['10','10'],['20','20'],['50','50']])}
          </section>
          <section className="settings-section settings-answer-options" aria-label="Answer preferences">
            <button className="settings-more" type="button" aria-expanded={answerOptions} onClick={()=>setAnswerOptions(value=>!value)}>Answer options <Icon name="chevronDown" size={16}/></button>
            {answerOptions&&<div className="settings-pair">
            {field('difficulty','Multiple-choice difficulty',[['random','Random'],['similar','Challenging']],{disabled:noGuess||mapLocation})}
            {field('spelling','Spelling',[['exact','Exact spelling'],['flexible','Ignore case and accents']],{disabled:noGuess||mapLocation||draft.clue==='reverse'})}
            </div>}
          </section>
        </div>:<>
        <section className="settings-section settings-display" aria-label="Appearance and learning feedback">
          <h3>Appearance &amp; feedback <small>Changes immediately</small></h3>
          <div className="settings-pair">
            <div className="setting-field setting-theme">
              <span className="setting-label" id="setting-label-theme">Theme</span>
              <div className="theme-bank" role="group" aria-labelledby="setting-label-theme">
                {['light','dark','system'].map(value=><button type="button" key={value} className="theme-option" aria-pressed={theme===value} onClick={()=>onTheme(value)}><Icon name={value==='light'?'sun':value==='dark'?'moon':'monitor'} size={18}/>{value==='light'?'Light':value==='dark'?'Dark':'Follow system'}</button>)}
              </div>
            </div>
            <div className="setting-field setting-facts">
              <span className="setting-label">Flag facts</span>
              <label className="settings-facts-toggle"><span>Show after correct answers</span><input type="checkbox" aria-label="Flag facts" checked={showFacts} onChange={event=>onShowFacts(event.target.checked)}/><span className="settings-switch" aria-hidden="true"/></label>
            </div>
          </div>
        </section>
        </>}
      </div>
      <footer className="settings-footer">
        {confirmReset?<><p className="settings-note">This removes all saved app data.</p><div className="settings-footer-actions">
          <button type="button" className="hint-button" onClick={()=>{setConfirmReset(false);setResetError(false);}}>Cancel reset</button>
          <button type="button" className="settings-confirm-reset" onClick={resetQuiz}>Confirm reset all data</button>
        </div></>:<>
        <button type="button" className="settings-reset" onClick={()=>setConfirmReset(true)}>Reset all data</button>
        <p className="settings-note">{locked?'Quiz settings are locked for this round.':changed?'Applying starts a new session.':''}</p>
        <div className="settings-footer-actions">
          <button type="button" className="hint-button" onClick={close}>{changed&&!locked?'Cancel':'Close'}</button>
          <button type="submit" className="submit" disabled={locked||!changed}>Apply settings</button>
        </div></>}
      </footer>
    </form>
  </dialog>;
}
