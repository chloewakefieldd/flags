export interface OutlineMetrics {width:number;height:number;centre:number[];largest:number}
export function outlineMetrics(path:string,centreX:number):OutlineMetrics|null{
  if(!path)return null;
  const pieces=path.match(/M[^M]+/g)??[];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,largest=0;
  for(const piece of pieces){
    const pairs=[...piece.matchAll(/(-?[0-9]+(?:\.[0-9]+)?),(-?[0-9]+(?:\.[0-9]+)?)/g)];
    if(!pairs.length)continue;
    const shift=360*Math.round((centreX-Number(pairs[0][1]))/360);
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for(const [,xs,ys] of pairs){const x=Number(xs)+shift,y=Number(ys);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
    left=Math.min(left,l);right=Math.max(right,r);top=Math.min(top,t);bottom=Math.max(bottom,b);
    largest=Math.max(largest,Math.min(r-l,b-t));
  }
  if(!Number.isFinite(left))return null;
  return {width:right-left,height:bottom-top,centre:[(left+right)/2,(top+bottom)/2],largest};
}
// Allow extra zoom only when the real outline is too small at ordinary zoom.
// The underlying world raster has finite resolution; cap extreme magnification.
export function mapZoomLimit(metrics:OutlineMetrics|null,size:{w:number;h:number}):number{
  if(!metrics||metrics.largest<=0)return 40;
  const scale=Math.max(.001,Math.min(size.w/360,size.h/180));
  return Math.max(40,Math.min(240,24/(metrics.largest*scale)));
}
export function fitOutline(metrics:OutlineMetrics|null,size:{w:number;h:number},point:number[]):{zoom:number;centre:number[]}{
  if(!metrics)return {zoom:4.5,centre:point};
  const scale=Math.min(size.w/360,size.h/180);
  const z=Math.min(size.w*.8/Math.max(metrics.width,.001),size.h*.8/Math.max(metrics.height,.001))/Math.max(scale,.001);
  return {zoom:Math.max(1.05,Math.min(mapZoomLimit(metrics,size),z)),centre:metrics.centre};
}

 // Fit the principal geographic cluster rather than distant overseas
 // territories. Keep nearby islands and connected dateline pieces.
export function focusOutline(path:string,point:number[]):OutlineMetrics|null{
 const parts=(path.match(/M[^M]+/g)??[]).map(piece=>({piece,metrics:outlineMetrics(piece,point[0])})).filter((part):part is {piece:string;metrics:OutlineMetrics}=>part.metrics!==null);
 if(!parts.length)return null;
 const extent=(m:OutlineMetrics)=>m.width*m.height;
 const main=parts.reduce((a,b)=>extent(a.metrics)>=extent(b.metrics)?a:b);
 // Keep nearby separated territories (e.g. the West Bank and Gaza).
 const margin=Math.max(1.5,Math.max(main.metrics.width,main.metrics.height)*.28);
 const selected=new Set([main]);
 function distance(a:OutlineMetrics,b:OutlineMetrics){
  const dx=Math.max(0,Math.abs(a.centre[0]-b.centre[0])-(a.width+b.width)/2);
  const dy=Math.max(0,Math.abs(a.centre[1]-b.centre[1])-(a.height+b.height)/2);
  return Math.hypot(dx,dy);
 }
 // Join neighbouring substantial islands without letting chains of tiny
 // remote islands expand the camera to the whole ocean.
 let changed=true;
 while(changed){
  changed=false;
  for(const part of parts){
   if(selected.has(part))continue;
   if([...selected].some(anchor=>distance(anchor.metrics,part.metrics)<=margin&&(anchor===main||extent(anchor.metrics)>=extent(main.metrics)*.02))){
    selected.add(part);changed=true;
   }
  }
 }
 return outlineMetrics([...selected].map(part=>part.piece).join(''),point[0]);
}
// earth.webp is 5400 × 2700 (15 source pixels per degree). Limit
// automatic framing to 2.5 CSS pixels per source pixel, and deliberate
// manual zoom to 4. This keeps a useful regional view for microstates.
const satellitePixelsPerDegree=5400/360;
export function focusedZoomLimit(size:{w:number;h:number},manual=false):number{
 const scale=Math.max(.001,Math.min(size.w/360,size.h/180));
 return Math.max(1.05,Math.min(240,satellitePixelsPerDegree*(manual?4:2.5)/scale));
}
// Back off the automatic camera uniformly for a clearer satellite clue.
// Manual zoom remains available at its existing resolution limit.
const clueZoomFactor=.85;
export function fitFocusedOutline(metrics:OutlineMetrics|null,size:{w:number;h:number},point:number[]):{zoom:number;centre:number[]}{
 if(!metrics)return {zoom:Math.max(1.05,Math.min(4.5,focusedZoomLimit(size))*clueZoomFactor),centre:point};
 const scale=Math.max(.001,Math.min(size.w/360,size.h/180));
 // A geographic clue needs its surroundings as much as its outline.
 // Ordinary countries occupy about half the limiting dimension; very
 // extensive countries gradually approach the previous 82% framing.
 const span=Math.max(metrics.width,metrics.height);
 const coverage=.52+.30*Math.max(0,Math.min(1,(span-15)/105));
 const fit=Math.min(size.w*coverage/Math.max(metrics.width,.001),size.h*coverage/Math.max(metrics.height,.001))/scale;
 // Keep a minimum regional extent on the shorter viewport axis. Smaller
 // outlines receive more context even when raster resolution permits zoom.
 const contextSpan=10+12/(1+span/2);
 const context=Math.min(size.w,size.h)/contextSpan/scale;
 return {zoom:Math.max(1.05,Math.min(focusedZoomLimit(size),fit,context)*clueZoomFactor),centre:metrics.centre};
}
// A focused viewport must stay inside the raster vertically. In unusually
// tall frames, keep the full horizontal extent and compress only the
// otherwise off-image latitude span. The explicit whole-world view retains
// its original aspect ratio.
export function focusedViewHeight(height:number,zoom:number):number{
 return zoom>1.001?Math.min(180,height):height;
}
