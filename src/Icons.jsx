import React from 'react';

const paths = {
  settings: <><circle cx="12" cy="12" r="3"/><path d="M9 3h6l.8 3 2.7 1.5 3-.8 1.5 3-2.2 2.3v3L22 17l-1.5 3-3-.8-2.7 1.5L14 23h-4l-.8-2.3-2.7-1.5-3 .8L2 17l2.2-2v-3L2 9.7l1.5-3 3 .8L9 6z" transform="translate(1 0) scale(.92)"/></>,
  stats: <><path d="M4 20h16M6 17v-5m6 5V7m6 10V4"/></>,
  next: <path d="M5 12h13m-5-5 5 5-5 5"/>,
  bulb: <><path d="M9 16.4c0-1.4-.7-2.2-1.6-3.2a6.1 6.1 0 1 1 9.2 0c-.9 1-1.6 1.8-1.6 3.2Zm.7 3h4.6m-3.5 2h2.4"/></>,
  sun: <><circle cx="12" cy="12" r="3.7"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.5 1.5m11.2 11.2 1.5 1.5M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5"/></>,
  moon: <path d="M20.5 14.6A8.7 8.7 0 0 1 9.4 3.5a8.7 8.7 0 1 0 11.1 11.1Z"/>,
  flag: <><path d="M5.5 21V4m0 1c4.5-4 8.5 3.5 14-.8v10c-5.5 4.3-9.5-3.2-14 .8"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.1" ry="9"/><path d="M3 12h18"/></>,
  keyboard: <><rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M6 9h.5m3 0h.5m3 0h.5m3 0h.5M6 12h.5m3 0h.5m3 0h.5m3 0h.5M8.5 15h7"/></>,
  grid: <>{[[4,4],[13,4],[4,13],[13,13]].map(([x,y])=><rect key={x+'-'+y} x={x} y={y} width="6.5" height="6.5" rx="1.2"/>)}</>,
  help: <><circle cx="12" cy="12" r="8.7"/><path d="M9.6 9a2.45 2.45 0 1 1 4.4 1.5c-1.1 1.1-2 1.1-2 2.8"/><path d="M12 16.5h.01"/></>,
  plus: <path d="M5 12h14m-7-7v14"/>, minus: <path d="M5 12h14"/>,
  locate: <><circle cx="12" cy="12" r="6.5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1.5"/></>,
  flagMap: <><path d="M3 19V4m0 1c3-3 5 2 8-1v7c-3 3-5-2-8 1"/><path d="m13 13 3-2 5 2v7l-5-2-3 2zM16 11v7"/></>,
  map: <><path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/></>,
  outline: <path d="m3 8 5-5 4 3 5-1 4 6-3 3-1 5-6 2-3-5-4-2z"/>,
  shuffle: <><path d="M3 6h3c4 0 6 12 11 12h4m-4-4 4 4-4 4M3 18h3c2 0 4-3 5-6m3-4c1-1 2-2 3-2h4m-4-4 4 4-4 4"/></>,
  game: <><path d="M7 7h10a4 4 0 0 1 4 4l1 5a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l1-5a4 4 0 0 1 4-4zM6 11h5m-2.5-2.5v5m7-2.5h.01m3 2h.01"/></>,
  friends: <><g transform="translate(0 -1) scale(.65)" strokeWidth="2.15"><><path d="M7 7h10a4 4 0 0 1 4 4l1 5a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l1-5a4 4 0 0 1 4-4zM6 11h5m-2.5-2.5v5m7-2.5h.01m3 2h.01"/></></g><g transform="translate(8 9) scale(.65)" strokeWidth="2.15"><><path d="M7 7h10a4 4 0 0 1 4 4l1 5a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l1-5a4 4 0 0 1 4-4zM6 11h5m-2.5-2.5v5m7-2.5h.01m3 2h.01"/></></g></>,
  sliders: <><path d="M4 6h5m4 0h7M4 12h10m4 0h2M4 18h3m4 0h9"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="9" cy="18" r="2"/></>,
  chevronDown: <path d="m6 9 6 6 6-6"/>,
  monitor: <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/></>,
  repeat: <><path d="M4 7h15l-3-3m3 3-3 3M20 17H5l3-3m-3 3 3 3"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></>,
  list: <><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1"/></>,
  exam: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
  compare: <><rect x="3" y="5" width="7" height="14" rx="1"/><rect x="14" y="5" width="7" height="14" rx="1"/><path d="M10 9h4m-4 6h4"/></>,
  letters: <><path d="m3 19 5-14 5 14M5 14h6M16 10h5m-5 9h5M18.5 10v9"/></>,
  layersAlt: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-8 9 8 5 8-5m-16 5 8 5 8-5"/></>,
  share: <><path d="M12 15V3m-4 4 4-4 4 4M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  trophy: <><path d="M7 3h10v6a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4M12 14v5m-5 2h10"/></>,
  checkCircle: <><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5 5.5-6"/></>,
  xCircle: <><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></>,
  minusCircle: <><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></>,
  check: <path d="m4.5 12 5 5 10-11"/>, close: <path d="m6 6 12 12M18 6 6 18"/>,
  enter: <path d="M19 5v7a2 2 0 0 1-2 2H5m4-4-4 4 4 4"/>,
  info: <><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-8h.01"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5ZM4 12l8 4.5 8-4.5M4 16.5l8 4.5 8-4.5"/></>,
  book: <><path d="M3 5c4-1.5 7-.5 9 1.5C14 4.5 17 3.5 21 5v14c-4-1-7-.4-9 1.5-2-1.9-5-2.5-9-1.5zM12 6.5v14"/></>,
};
export function Icon({name, size=20}) {
  const maskId=React.useId();
  if(name==='flagFriends'||name==='worldFriends'){
    const globe=name==='worldFriends';
    // Use a wider canvas, keeping the same height and baseline as the other
    // game icons. Mask just the foreground silhouette, not a rectangular area.
    const foreground=globe?'translate(5.24 2.15) scale(.98)':'translate(4.5 1.5) scale(1)';
    return <svg className="multiplayer-mode-icon" width={size*34/24} height={size} viewBox="0 0 34 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs><mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="34" height="24">
        <rect width="34" height="24" fill="white" stroke="none"/>
        <g transform={foreground} fill="black" stroke="black" strokeWidth="3.8">
          {globe?<circle cx="12" cy="12" r="9"/>:<><path d="M5.5 5c4.5-4 8.5 3.5 14-.8v10c-5.5 4.3-9.5-3.2-14 .8Z"/><path d="M5.5 4v17" fill="none"/></>}
        </g>
      </mask></defs>
      <g mask={'url(#'+maskId+')'} strokeWidth="2.25">
        <g transform="translate(-.5 -.5) scale(.72)">{paths.game}</g>
        <g transform="translate(17.2 -.5) scale(.72)">{paths.game}</g>
      </g>
      <g transform={foreground}>{globe?paths.globe:paths.flag}</g>
    </svg>;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
