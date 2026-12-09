import React from 'react';
import shapes from '../region-icons.json';

// Natural Earth 1:110m admin-0 geometry (public domain), simplified for icons.
// Continental silhouettes are illustrative, not a precise depiction of quiz membership.
export function RegionIcon({region,progress}){
  const shape=shapes[region],gradientId=React.useId();
  const ratio=progress===undefined?undefined:Math.max(0,Math.min(1,progress));
  const stop=(ratio??0)*100+'%';
  return <svg viewBox={region==='World'?'0 4 80 46':'0 0 80 54'} width="64" height="44" aria-hidden="true" className="region-icon" data-progress={ratio}>
    {ratio!==undefined&&<defs><linearGradient id={gradientId} x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stopColor="var(--around-the-world-won)"/>
      <stop offset={stop} stopColor="var(--around-the-world-won)"/>
      <stop offset={stop} stopColor="currentColor" stopOpacity=".38"/>
      <stop offset="100%" stopColor="currentColor" stopOpacity=".38"/>
    </linearGradient></defs>}
    <path className="region-fill" d={shape.fill} fill={ratio===undefined?'currentColor':'url(#'+gradientId+')'} fillOpacity={ratio===undefined?.22:1}/>
    <path d={shape.outline} fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" strokeLinecap="round"/>
  </svg>;
}
