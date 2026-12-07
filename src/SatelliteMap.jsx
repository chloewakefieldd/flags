import React, {useEffect, useRef, useState} from 'react';
import {Icon} from './Icons';

const levels = [1, 1.6, 2.7, 4.5, 8, 14, 24, 40];
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

// Share in-flight and completed outline requests with the next-round preloader.
const outlineCache = new Map();
const resolvedOutlines = new Map();
export function preloadCountryOutline(id) {
  if(!outlineCache.has(id)) {
    const request = fetch('/geography/' + id + '.json')
      .then(response => {
        if(!response.ok) throw new Error('Outline unavailable');
        return response.json();
      })
      .then(path=>{
        if(outlineCache.get(id)===request) resolvedOutlines.set(id,path);
        return path;
      })
      .catch(() => {
        if(outlineCache.get(id) === request) outlineCache.delete(id);
        return '';
      });
    outlineCache.set(id,request);
    if(outlineCache.size > 8) {
      const oldest = outlineCache.keys().next().value;
      outlineCache.delete(oldest);
      resolvedOutlines.delete(oldest);
    }
  }
  return outlineCache.get(id);
}

export function SatelliteMap({country}) {
  const frame = useRef(null);
  const drag = useRef(null);
  const [size,setSize] = useState({w:540,h:300});
  const [level,setLevel] = useState(0);
  const [centre,setCentre] = useState(country.point);
  const [outline,setOutline] = useState(()=>resolvedOutlines.get(country.id) ?? '');
  useEffect(() => {
    let active = true;
    preloadCountryOutline(country.id).then(path=>{if(active) setOutline(path);});
    return ()=>{active = false;};
  }, [country.id]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize({w:entry.contentRect.width,h:entry.contentRect.height});
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  // At world scale keep all longitudes and the full inhabited latitude range in view.
  const scale = Math.max(.001, Math.min(size.w/360, size.h/180))*levels[level];
  const width = size.w/scale, height = size.h/scale;
  const [cx,cy] = level ? centre : [180,90];
  const top = height >= 180 ? (180-height)/2 : clamp(cy-height/2,0,180-height);
  const left = cx-width/2;
  const [x,y] = country.point;
  const px = 1/scale;
  const small = country.area < 65000;
  const markerRadius = (level ? 9 : 11) * px;
  function changeLevel(next) {
    if (!level) setCentre(country.point);
    setLevel(clamp(next,0,levels.length-1));
  }
  function startPan(e) {
    if (!level || e.button !== 0) return;
    drag.current = [e.clientX,e.clientY,cx,top+height/2];
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pan(e) {
    if (!drag.current) return;
    const [sx,sy,ox,oy] = drag.current;
    const lon = ((ox-(e.clientX-sx)/scale)%360+360)%360;
    setCentre([lon,clamp(oy-(e.clientY-sy)/scale,height/2,180-height/2)]);
  }
  return <div className="map-shell">
    <div ref={frame} className={'map-picture'+(level?' zoomed':'')}>
    <svg className="world" viewBox={[left,top,width,height].join(' ')} preserveAspectRatio="none"
      role="img" aria-label="Unlabelled satellite world map. The target country is highlighted in amber."
      onPointerDown={startPan} onPointerMove={pan} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null} onLostPointerCapture={()=>drag.current=null}>
      {[-360,0,360].map(offset=><g key={offset} transform={'translate('+offset+' 0)'}>
        <image href="/geography/earth.webp" x="0" y="0" width="360" height="180" preserveAspectRatio="none"/>
        {outline && <path d={outline} fill="#ffaf55" fillOpacity=".68" fillRule="evenodd" stroke="#ffd29a" strokeWidth={1.55*px} strokeLinejoin="round"/>}
        {(small || !outline) && <g fill="none" stroke="#ffca83" strokeWidth={2*px}>
          <circle cx={x} cy={y} r={markerRadius} stroke="#282c26" strokeOpacity=".45" strokeWidth={4.5*px}/>
          <circle cx={x} cy={y} r={markerRadius}/>
          <circle cx={x} cy={y} r={2.7*px} fill="#ffd095" strokeWidth="0"/>
        </g>}
      </g>)}
    </svg>
    </div>
    <div className="map-toolbar">
    <span className="imagery-credit">NASA Blue Marble</span>
    <div className="map-controls" role="group" aria-label="Map controls">
      <button type="button" title="Zoom in" aria-label="Zoom in" disabled={level===levels.length-1} onClick={()=>changeLevel(level+1)}><Icon name="plus" size={18}/></button>
      <button type="button" title="Zoom out" aria-label="Zoom out" disabled={!level} onClick={()=>changeLevel(level-1)}><Icon name="minus" size={18}/></button>
      <button type="button" aria-label={level?'Show whole world':'Zoom to highlighted country'} title={level?'Show whole world':'Zoom to highlighted country'} onClick={()=>{setCentre(country.point);setLevel(level?0:3)}}><Icon name={level?'globe':'locate'} size={18}/></button>
    </div>
    </div>
  </div>;
}
