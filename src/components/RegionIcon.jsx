import React from 'react';
import shapes from '../region-icons.json';

// Natural Earth 1:110m admin-0 geometry (public domain), simplified for icons.
// Continental silhouettes are illustrative, not a precise depiction of quiz membership.
export function RegionIcon({region}){
  const shape=shapes[region];
  return <svg viewBox={region==='World'?'0 4 80 46':'0 0 80 54'} width="64" height="44" aria-hidden="true" className="region-icon">
    <path d={shape.fill} fill="currentColor" fillOpacity=".22"/>
    <path d={shape.outline} fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" strokeLinecap="round"/>
  </svg>;
}
