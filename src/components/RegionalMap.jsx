import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import countries from '../countries.json';
import {preloadCountryOutline} from '../SatelliteMap';
import {regionOf} from '../learning';
import {Icon} from '../Icons';
import {countryDistanceKm} from '../engine/progression';

const wrap = (x, centre) => x + 360 * Math.round((centre - x) / 360);

// Cut the longitude circle at its largest empty gap so Pacific islands stay together.
function frameFor(points) {
  const xs = points.map(([x]) => x).sort((a,b)=>a-b);
  let gap = -1, start = xs[0];
  xs.forEach((x,i)=>{
    const next = xs[(i+1)%xs.length] + (i===xs.length-1?360:0);
    if(next-x>gap){gap=next-x;start=next%360;}
  });
  const centreX = start + (360-gap)/2;
  const ys = points.map(([,y])=>y);
  const top=Math.min(...ys), bottom=Math.max(...ys);
  return {x:centreX, y:(top+bottom)/2, w:Math.max(6,360-gap)*1.2+4, h:Math.max(5,bottom-top)*1.2+4};
}

function usePaths(pool) {
  const [paths,setPaths]=useState({});
  useEffect(()=>{
    let active=true;
    (async()=>{
      for(let i=0;i<pool.length&&active;i+=12){
        const entries=await Promise.all(pool.slice(i,i+12).map(async c=>[c.id,await preloadCountryOutline(c.id)]));
        if(active)setPaths(old=>({...old,...Object.fromEntries(entries)}));
      }
    })();
    return ()=>{active=false;};
  },[pool]);
  return paths;
}

// The label stays anchored to the country even when nearby hit areas need separating.
function placeMarkers(items,width,height,radius) {
  const placed=[];
  for(const item of items){
    let best, bestDistance=-1;
    for(let ring=0;ring<=6;ring++){
      const count=ring?ring*8:1;
      for(let i=0;i<count;i++){
        const angle=2*Math.PI*i/count;
        const x=Math.max(radius,Math.min(width-radius,item.x+ring*radius*Math.cos(angle)));
        const y=Math.max(radius,Math.min(height-radius,item.y+ring*radius*Math.sin(angle)));
        const distance=placed.reduce((min,p)=>Math.min(min,Math.hypot(x-p.mx,y-p.my)),Infinity);
        if(distance>bestDistance){best={...item,mx:x,my:y};bestDistance=distance;}
        if(distance>=radius*2)break;
      }
      if(bestDistance>=radius*2)break;
    }
    placed.push(best);
  }
  return placed;
}

// Merge overlapping touch targets. Tapping a group magnifies that patch of the map.
function groupNearby(items){
  let groups=items.map(item=>({x:item.x,y:item.y,members:[item]}));
  for(let i=0;i<groups.length;i++){
    const a=groups[i];
    const j=groups.findIndex((b,k)=>k>i && Math.hypot(a.x-b.x,a.y-b.y)<44);
    if(j<0)continue;
    const members=[...a.members,...groups[j].members];
    groups.splice(j,1);
    groups[i]={members,x:members.reduce((sum,p)=>sum+p.x,0)/members.length,y:members.reduce((sum,p)=>sum+p.y,0)/members.length};
    i=-1;
  }
  return groups;
}

export function RegionalMap({target, other, selectedId, reveal=false, onPick, locked=false, world=false, maxHeight=Infinity,compact=false}) {
  const compare=Boolean(other);
  const region=world?'World':regionOf(target.id);
  const pool=useMemo(()=>compare?[target,other]:countries.filter(c=>world||regionOf(c.id)===region),[compare,other,compare?target:null,region]);
  const paths=usePaths(pool);
  const pair=reveal&&selectedId&&selectedId!==target.id;
  const frame=useMemo(()=>world&&!pair?{x:180,y:90,w:360,h:180}:frameFor(pool.filter(c=>!pair||c.id===target.id||c.id===selectedId).map(c=>c.point)),[pool,pair,selectedId,target.id,world]);
  const viewport=useRef(null),anchor=useRef(null);
  const [width,setWidth]=useState(600);
  const [zoom,setZoom]=useState(1);
  useLayoutEffect(()=>{
    const node=viewport.current;
    const measure=()=>{if(node.clientWidth)setWidth(node.clientWidth);};
    measure();
    const observer=new ResizeObserver(measure);observer.observe(node);
    return ()=>observer.disconnect();
  },[]);
  const height=Math.round(Math.min(maxHeight,compare?270:430,Math.max(compare?150:295,width*(compare ? .48 : .68))));
  const w=width*zoom,h=height*zoom;
  const scale=Math.max(.1,Math.min((width-48)/frame.w,(height-48)/frame.h))*zoom;
  const left=frame.x-w/(2*scale),top=frame.y-h/(2*scale);
  const items=pool.map((country,index)=>({country,index,x:(wrap(country.point[0],frame.x)-left)*scale,y:(country.point[1]-top)*scale}));
  const result=compare||reveal;
  const resultItems=result?[items.find(i=>i.country.id===target.id),items.find(i=>i.country.id===(other?.id??selectedId)&&i.country.id!==target.id)].filter(Boolean):[];
  const smallItems=result?[]:items.filter(({country})=>!paths[country.id]||Math.sqrt(country.area)/111*scale<9);
  const groups=zoom<16?groupNearby(smallItems):[];
  const singles=zoom===16?smallItems:groups.filter(g=>g.members.length===1).map(g=>g.members[0]);
  const markers=result?placeMarkers(resultItems,w,h,13):zoom===16?placeMarkers(singles,w,h,22):singles.map(p=>({...p,mx:p.x,my:p.y}));
  function splitGroup(group){
    const ids=new Set(group.members.map(p=>p.country.id));
    let next=Math.min(16,zoom*2);
    for(;next<16;next=Math.min(16,next*2)){
      const factor=next/zoom;
      const projected=items.filter(({country})=>!paths[country.id]||Math.sqrt(country.area)/111*scale*factor<9).map(item=>({...item,x:item.x*factor,y:item.y*factor}));
      if(!groupNearby(projected).some(g=>g.members.length>1&&g.members.some(p=>ids.has(p.country.id))))break;
    }
    changeZoom(next,group);
  }
  function showAll(){anchor.current=null;setZoom(1);viewport.current.scrollTo(0,0);}
  function changeZoom(next,point){
    const node=viewport.current;
    anchor.current=point?{x:point.x/w,y:point.y/h}:{x:(node.scrollLeft+width/2)/w,y:(node.scrollTop+height/2)/h};
    setZoom(next);
  }
  useLayoutEffect(()=>{
    if(!anchor.current)return;
    viewport.current.scrollLeft=anchor.current.x*w-width/2;
    viewport.current.scrollTop=anchor.current.y*h-height/2;
    anchor.current=null;
  },[zoom,w,h,width,height]);
  useLayoutEffect(()=>{if(reveal){setZoom(1);viewport.current.scrollTo(0,0);}},[reveal]);
  const colour=id=> (reveal||compare)&&id===target.id?'#ffd285':(reveal||compare)&&id===(other?.id??selectedId)?'#86ccff':'#bacac1';
  const loading=pool.some(c=>!(c.id in paths));
  const active=!compare&&!locked&&!loading;
  function buttonProps(item){
    if(!active)return {};
    return {role:'button',tabIndex:0,'aria-label':'Map location '+(item.index+1),'data-location':item.country.id,
      onClick:()=>onPick(item.country),onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onPick(item.country);}}};
  }
  return <div className={'regional-map'+(compare?' comparison-map':'')+(compact?' regional-map-compact':'')}>
    <div ref={viewport} className="map-scroll" style={{height}}>
      {loading&&!compare&&<span className="map-loading" role="status">Loading regional map…</span>}
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={compare?'img':'group'} aria-label={compare?'Locations of '+target.name+' and '+other.name:'Unlabelled map of '+region}>
        <g transform={`scale(${scale}) translate(${-left} ${-top})`}>
          {[-360,0,360,720].map(x=><image key={x} href="/geography/earth.webp" x={x} width="360" height="180" preserveAspectRatio="none"/>)}
          {items.map(item=>{
            const {country}=item, path=paths[country.id];
            if(!path)return null;
            const marked=smallItems.some(m=>m.country.id===country.id);
            return <g key={country.id} {...(!marked?buttonProps(item):{})} onClick={active?()=>onPick(country):undefined} fill={colour(country.id)} fillOpacity={(reveal||compare)&&[target.id,other?.id,selectedId].includes(country.id) ? .9 : .48} fillRule="evenodd">
              {[-360,0,360,720].map(x=><path key={x} transform={`translate(${x} 0)`} d={path} stroke="#253834" strokeWidth={1/scale}/>)}
            </g>;
          })}
        </g>
        {!result&&!loading&&groups.filter(g=>g.members.length>1).map(group=>{
          const key=group.members.map(p=>p.country.id).join(' ');
          const enlarge=()=>splitGroup(group);
          return <g key={key} role="button" tabIndex={0} data-group={key} aria-label={'Zoom into group of '+group.members.length+' small countries'}
            onClick={enlarge} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();enlarge();}}}>
            {compact?<><circle cx={group.x} cy={group.y} r="15" fill="#17364b" stroke="#d1e8f4" strokeWidth="1.5"/><circle cx={group.x} cy={group.y} r="11.5" fill="#28546a" stroke="#91c7e2" strokeWidth="1"/><text x={group.x} y={group.y+4} fill="#fff" textAnchor="middle" fontSize="11" fontWeight="800" pointerEvents="none">{group.members.length}</text></>:<><circle cx={group.x} cy={group.y} r="11" fill="#edf1df" stroke="#293d32" strokeWidth="2"/><text x={group.x} y={group.y+4} fill="#22362a" textAnchor="middle" fontSize="12" fontWeight="800">{group.members.length}</text></>}
            <circle cx={group.x} cy={group.y} r="22" fill="transparent"/>
          </g>;
        })}
        {!loading&&markers.map((item,index)=>{
          const {country,x,y,mx,my}=item;
          return <g key={country.id} {...buttonProps(item)}>
            <line x1={x} y1={y} x2={mx} y2={my} stroke="#24382d" strokeWidth="3" pointerEvents="none"/>
            <line x1={x} y1={y} x2={mx} y2={my} stroke="#f9fbf5" pointerEvents="none"/>
            <circle cx={mx} cy={my} r={result?11:6} fill={colour(country.id)} stroke="#23362b" strokeWidth="2"/>
            {result&&<text x={mx} y={my+4} textAnchor="middle" fill="#17271f" fontSize="12" fontWeight="800">{index+1}</text>}
            {active&&<circle cx={mx} cy={my} r="22" fill="transparent"/>}
          </g>;
        })}
      </svg>
    </div>
    {compare?<div className="map-key"><span>① {target.name}</span><span>② {other.name}</span></div>:<>
      <div className="map-toolbar"><span className="imagery-credit">{region} · NASA Blue Marble</span><div className="map-controls">
        <button className="region-reset" aria-label={'Show all '+region} disabled={zoom===1} onClick={showAll}><Icon name="globe" size={18}/><span>{compact?'Reset': 'Show all '+region}</span></button>
        <button aria-label="Zoom out of region" disabled={zoom===1} onClick={()=>changeZoom(zoom/2)}><Icon name="minus" size={18}/></button>
        <button aria-label="Zoom into region" disabled={zoom===16} onClick={()=>changeZoom(zoom*2)}><Icon name="plus" size={18}/></button>
      </div></div>
      {!reveal&&(compact||groups.some(g=>g.members.length>1))&&<small className="map-instruction">{groups.some(g=>g.members.length>1)?(compact?'Tap numbered clusters to zoom in.':'Tap a numbered group to zoom into nearby countries.'):'Tap a country or marker to answer.'}</small>}
      {reveal&&<div className="map-key" role="status"><span>Correct location · {target.name}</span>{selectedId&&selectedId!==target.id&&<><span>Your selection · {countries.find(c=>c.id===selectedId)?.name}</span><span>Approx. {Math.round(countryDistanceKm(target,countries.find(c=>c.id===selectedId))).toLocaleString('en-GB')} km between country reference points</span></>}</div>}
    </>}
  </div>;
}
