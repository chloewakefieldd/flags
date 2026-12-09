import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {letterHint} from '../game';
import {regions,regionOf,clueNames,practiceNames,eligible,skillKey,summary,progressBackup,parseProgressBackup,retentionLevel} from '../learning';
export function LetterHint({name, solved, onReveal, count}) {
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
export function Flag({country,alt="National flag of the country to identify"}) {
  const slot = useRef(null);
  const image = useRef(null);
  function fit() {
    const box = slot.current;
    const img = image.current;
    if(!box || !img || !img.naturalWidth || !img.naturalHeight) return;
    const {width,height} = box.getBoundingClientRect();
    const scale = Math.min(width/img.naturalWidth,height/img.naturalHeight);
    if(!(scale>0)) return;
    const fittedWidth=img.naturalWidth*scale+'px';
    const fittedHeight=img.naturalHeight*scale+'px';
    if(img.style.width!==fittedWidth)img.style.width=fittedWidth;
    if(img.style.height!==fittedHeight)img.style.height=fittedHeight;
    if(img.dataset.fitted!=='true')img.dataset.fitted='true';
  }
  useLayoutEffect(()=>{
    fit();
    // Keep layout writes outside ResizeObserver's notification cycle.
    // WebKit may remeasure the containing grid when the fitted image changes.
    let frame=0;
    const observer = new ResizeObserver(()=>{
      if(frame)return;
      frame=requestAnimationFrame(()=>{frame=0;fit();});
    });
    observer.observe(slot.current);
    return ()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame);};
  },[country.id]);
  return <div className="flag-picture" ref={slot}>
    <img ref={image} className={'flag'+(country.id==='np'?' flag-shaped':'')} src={'/flags/'+country.id+'.svg'}
      onLoad={fit} alt={alt} draggable="false"/>
  </div>;
}

