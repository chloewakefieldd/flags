import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import countries from '../countries.json';
import {Icon} from '../Icons';
import {SatelliteMap,preloadCountryOutline} from '../SatelliteMap';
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

// The shipped outlines are simplified geographic paths in equirectangular coordinates.
// Shift disconnected pieces near the country centre before fitting the silhouette.
export function CountryOutline({country}){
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

