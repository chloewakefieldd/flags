import React, {useEffect,useState} from 'react';
import {Offline} from './Offline';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {regions,clueNames,practiceNames} from '../learning';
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
export function Settings({dialog,settings,onApply,theme,onTheme,locked}){
  const [draft,setDraft]=useState(settings);
  useEffect(()=>setDraft(settings),[settings]);
  const change=(key,value)=>setDraft(previous=>({...previous,[key]:value,...(key==='clue'&&value==='study'&&!['random','complete'].includes(previous.practice)?{practice:'random'}:{})}));
  // Native radio controls preserve keyboard navigation and expose selection
  // to assistive technology. Small screens keep the more compact selects.
  const field=(key,label,options,bank=true)=>{
    const name=key==='spelling'?'Typed answer spelling':label;
    return <div className={'setting-field setting-'+key}>
      <span id={'setting-label-'+key}>{label}</span>
      <select className={bank?'setting-compact':undefined} aria-label={name} disabled={locked} value={draft[key]} onChange={event=>change(key,event.target.value)}>
        {options.map(([value,text])=><option key={value} value={value}>{text}</option>)}
      </select>
      {bank&&<div className="setting-bank" role="radiogroup" aria-labelledby={'setting-label-'+key}>
        {options.map(([value,text])=><label key={value} className="setting-option">
          <input type="radio" name={'setting-'+key} value={value} checked={draft[key]===value} disabled={locked} onChange={()=>change(key,value)}/>
          <span>{text}</span>
        </label>)}
      </div>}
    </div>;
  };
  return <Modal dialog={dialog} className="settings-dialog" title="Practice settings" onClose={()=>setDraft(settings)}>
    <form className="settings-form" onSubmit={event=>{event.preventDefault();if(!locked)onApply(draft);dialog.current.close();}}>
      {field('clue','Clues',Object.entries(clueNames))}
      {field('region','Region',['World',...Object.keys(regions)].map(region=>[region,region+' ('+(region==='World'?countries.length:regions[region].split(' ').length)+')']),false)}
      {field('practice','Practice mode',Object.entries(practiceNames).filter(([id])=>draft.clue!=='study'||['random','complete'].includes(id)))}
      {field('difficulty','Multiple-choice alternatives',[['random','Random'],['similar','More challenging (similar or nearby)']])}
      {field('length','Session length',[['all','Default / all'],['10','10 countries'],['20','20 countries'],['50','50 countries']])}
      {field('spelling','Spelling',[['exact','Exact spelling'],['flexible','Ignore case and accents']])}
      <div className="setting-field setting-theme">
        <span id="setting-label-theme">Appearance</span>
        <div className="setting-bank theme-bank" role="group" aria-labelledby="setting-label-theme">
          {['light','dark'].map(value=><button type="button" key={value} className="theme-option" aria-pressed={theme===value} onClick={()=>onTheme(value)}><Icon name={value==='light'?'sun':'moon'} size={18}/>{value==='light'?'Light':'Dark'}</button>)}
        </div>
      </div>
      <p className="settings-note">{locked?'Quiz settings are locked for this round. You can still change appearance.':'Changing quiz settings starts a new session. Appearance changes immediately without affecting progress.'}</p>
      <button type="submit" className="submit">{locked?'Done':'Apply settings'}</button>
    </form>
  </Modal>;
}
